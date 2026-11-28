// Zona horaria de las conexiones sobre `motorix_test`
// (009-despliegue-cumplimiento, T033; FR-005, FR-006): la base opera con la misma
// hora que el proceso y un hecho de la noche no cambia de día.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, getPool } from '../../config/db.js';
import { getTimeZoneOffset } from '../../config/db-options.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const modulo = (ruta) => JSON.stringify(new URL(`../../../${ruta}`, import.meta.url).href);

/** 19:00 del 30 de noviembre de 2026 en Ciudad de México (ya es 1 de diciembre en UTC). */
const INSTANTE = Date.parse('2026-12-01T01:00:00Z') / 1000;

/** Ejecuta un guion ES en otro proceso con la zona de Ciudad de México y devuelve su JSON. */
function enCiudadDeMexico(guion) {
  const resultado = spawnSync(process.execPath, ['--input-type=module', '-e', guion], {
    cwd: path.join(raiz, 'server'),
    env: { ...process.env, TZ: 'America/Mexico_City', DB_NAME: nombreBasePruebas() },
    encoding: 'utf8',
    timeout: 30000,
  });
  expect(`${resultado.status} ${resultado.stderr}`).toBe('0 ');
  return JSON.parse(resultado.stdout.trim().split('\n').at(-1));
}

const zonaDe = async (conexion) =>
  (await conexion.query('SELECT @@session.time_zone AS zona'))[0][0].zona;

beforeAll(async () => {
  await prepararBaseDePruebas();
  await limpiarTablas();
});

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
});

describe('conexiones', () => {
  test('el pool de pruebas fija en cada conexión nueva el desfase del proceso', async () => {
    const conexiones = await Promise.all([1, 2, 3].map(() => getPool().getConnection()));
    try {
      for (const conexion of conexiones) {
        expect(await zonaDe(conexion)).toBe(getTimeZoneOffset());
      }
    } finally {
      conexiones.forEach((conexion) => conexion.release());
    }
  });

  test('el pool del servidor fija la zona y descarta las conexiones inactivas', () => {
    const salida = enCiudadDeMexico(`
      import { getPool, closePool } from ${modulo('server/config/db.js')};
      const pool = getPool();
      const conexiones = await Promise.all([1, 2, 3].map(() => pool.getConnection()));
      const zonas = [];
      for (const conexion of conexiones) {
        zonas.push((await conexion.query('SELECT @@session.time_zone AS zona'))[0][0].zona);
        conexion.release();
      }
      const { maxIdle, idleTimeout } = pool.pool.config;
      await closePool();
      console.log(JSON.stringify({ zonas, maxIdle, idleTimeout }));
    `);
    expect(salida).toEqual({ zonas: ['-06:00', '-06:00', '-06:00'], maxIdle: 2, idleTimeout: 240000 });
  });

  test('las conexiones de los scripts usan la misma zona', () => {
    const salida = enCiudadDeMexico(`
      import { connect, loadEnvironment } from ${modulo('database/scripts/cli.mjs')};
      await loadEnvironment(true);
      const conexion = await connect(process.env);
      const [[fila]] = await conexion.query('SELECT @@session.time_zone AS zona');
      await conexion.end();
      console.log(JSON.stringify(fila));
    `);
    expect(salida).toEqual({ zona: '-06:00' });
  });

  test('NOW() coincide con la fecha local del proceso', async () => {
    const fechaLocal = () => {
      const ahora = new Date();
      const dos = (n) => String(n).padStart(2, '0');
      return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
    };
    const antes = fechaLocal();
    const [[{ hoy }]] = await getPool().query("SELECT DATE_FORMAT(NOW(), '%Y-%m-%d') AS hoy");
    expect([antes, fechaLocal()]).toContain(hoy);
  });
});

describe('un hecho de las 19:00 en Ciudad de México', () => {
  test('conserva su día en la base y al leerlo', () => {
    const salida = enCiudadDeMexico(`
      import { getPool, closePool } from ${modulo('server/config/db.js')};
      const conexion = await getPool().getConnection();
      await conexion.query('SET @@timestamp = ?', [${INSTANTE}]);
      const [[base]] = await conexion.query(
        "SELECT DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i') AS ahora, DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS hoy");
      const [alta] = await conexion.query(
        "INSERT INTO audit_log (action, entity_type) VALUES ('PRUEBA_ZONA', 'PRUEBA')");
      const [[fila]] = await conexion.query('SELECT created_at FROM audit_log WHERE id = ?', [alta.insertId]);
      await conexion.query('DELETE FROM audit_log WHERE id = ?', [alta.insertId]);
      await conexion.query('SET @@timestamp = DEFAULT');
      conexion.release();
      await closePool();
      console.log(JSON.stringify({ ...base, instante: fila.created_at.getTime() / 1000, dia: fila.created_at.getDate() }));
    `);
    expect(salida).toEqual({ ahora: '2026-11-30 19:00', hoy: '2026-11-30', instante: INSTANTE, dia: 30 });
  });
});
