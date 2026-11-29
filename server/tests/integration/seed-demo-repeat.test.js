// Carga de demostración sobre `motorix_test`: rechazos y repetición
// (009-despliegue-cumplimiento, T079; FR-030, FR-031, FR-034, FR-035).
// ATENCIÓN: como todas las suites de integración, VACÍA las tablas de la base de
// pruebas antes y después.
//
// Las contraseñas se generan al ejecutar las pruebas.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const guion = path.join(raiz, 'database', 'demo', 'seed-demo.mjs');
const generar = () => `Aa1${randomBytes(12).toString('base64url')}`;
const claves = () => ({
  DEMO_ADMIN_PASSWORD: generar(),
  DEMO_RECEPCION_PASSWORD: generar(),
  DEMO_MECANICO_PASSWORD: generar(),
});
const CUENTAS = [
  ['admin', 'DEMO_ADMIN_PASSWORD'],
  ['recepcion', 'DEMO_RECEPCION_PASSWORD'],
  ['mecanico', 'DEMO_MECANICO_PASSWORD'],
];
const ESPERA = 180000;
const TABLAS = [
  'users', 'settings', 'service_types', 'clients', 'vehicles', 'parts', 'service_orders', 'order_services',
  'order_labor', 'order_entries', 'order_parts', 'inventory_movements', 'payments', 'tickets', 'appointments',
  'maintenance_plans', 'client_notices', 'notification_reads', 'terms_versions', 'terms_acceptances', 'audit_log',
];

/** Entorno del proceso sin contraseñas de demostración previas, con los cambios indicados. */
function entorno(cambios = {}) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([clave]) => !clave.startsWith('DEMO_')));
  return { ...base, DB_NAME: nombreBasePruebas(), ...cambios };
}

const cargar = (argumentos, env) =>
  spawnSync(process.execPath, [guion, ...argumentos], { cwd: raiz, env, encoding: 'utf8', timeout: ESPERA });
const confirmar = () => `--confirmar=${nombreBasePruebas()}`;

const filas = async (sql, parametros) => (await getPool().query(sql, parametros))[0];
const una = async (sql, parametros) => (await filas(sql, parametros))[0];

const filasPorTabla = async () => {
  const resultado = {};
  for (const tabla of TABLAS) resultado[tabla] = Number((await una(`SELECT COUNT(*) AS total FROM ${tabla}`)).total);
  return resultado;
};

/** Contenido completo, sin lo único que la repetición puede cambiar (hash y su fecha). */
const contenido = async () => {
  const resultado = {};
  for (const tabla of TABLAS) {
    const registros = await filas(`SELECT * FROM ${tabla} ORDER BY 1`);
    resultado[tabla] =
      tabla === 'users' ? registros.map(({ password_hash: _hash, updated_at: _fecha, ...resto }) => resto) : registros;
  }
  return resultado;
};

const sinMostrar = (resultado, valores) => {
  const salida = `${resultado.stdout}${resultado.stderr}`;
  for (const valor of Object.values(valores).filter(Boolean)) {
    expect({ muestraUnaContrasena: salida.includes(valor) }).toEqual({ muestraUnaContrasena: false });
  }
};

beforeAll(async () => {
  await prepararBaseDePruebas();
  await limpiarTablas();
}, ESPERA);

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
}, ESPERA);

describe('no escribe si algo no es correcto', () => {
  const nadaEscrito = async () => expect(Object.values(await filasPorTabla()).every((total) => total === 0)).toBe(true);

  test.each([
    ['sin --confirmar', []],
    ['con otra base', ['--confirmar=otra_test']],
  ])('%s muestra el destino y se detiene, aun sin contraseñas', async (_caso, argumentos) => {
    const resultado = cargar(argumentos, entorno());

    expect(resultado.status).not.toBe(0);
    expect(resultado.stdout).toContain(`Base: ${nombreBasePruebas()}`);
    expect(resultado.stderr).toContain('--confirmar');
    await nadaEscrito();
  });

  test.each([
    ['falta una contraseña', { DEMO_MECANICO_PASSWORD: '' }],
    ['una contraseña es corta', { DEMO_ADMIN_PASSWORD: 'Corta1' }],
  ])('si %s', async (_caso, cambio) => {
    const valores = { ...claves(), ...cambio };
    const resultado = cargar([confirmar()], entorno(valores));

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain(Object.keys(cambio)[0]);
    sinMostrar(resultado, valores);
    await nadaEscrito();
  });

  test.each(['--fecha=30-11-2026', '--fecha=2026-02-30', '--fecha=', '--otra=1'])('con el argumento %s', async (argumento) => {
    const resultado = cargar([confirmar(), argumento], entorno(claves()));

    expect(resultado.status).not.toBe(0);
    await nadaEscrito();
  });

  test('no carga server/.env por su cuenta', async () => {
    const sinBase = Object.fromEntries(Object.entries(entorno(claves())).filter(([clave]) => !clave.startsWith('DB_')));
    const resultado = cargar([confirmar()], sinBase);

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('Faltan variables de entorno');
    await nadaEscrito();
  });

  test('no fija identificadores al insertar', () => {
    const codigo = readFileSync(guion, 'utf8');

    expect(codigo).not.toMatch(/INSERT\s+(IGNORE\s+)?INTO\s+\w+\s*\(\s*id\b/i);
    expect(codigo).not.toMatch(/dotenv|loadEnvironment/);
  });
});

describe('repetición', () => {
  const primeras = claves();
  const segundas = claves();
  let conteos;
  let antes;
  let segunda;

  beforeAll(async () => {
    const primera = cargar([confirmar()], entorno(primeras));
    expect(`${primera.status} ${primera.stderr}`).toBe('0 ');
    conteos = await filasPorTabla();

    // Cambios hechos «desde el sistema» entre las dos cargas.
    const admin = await una("SELECT id FROM users WHERE username = 'admin'");
    const version = await una('SELECT id FROM terms_versions');
    await filas("UPDATE users SET active = 0 WHERE username = 'recepcion'");
    await filas("UPDATE clients SET phone = '000-999-9999' ORDER BY id LIMIT 1");
    await filas("UPDATE settings SET setting_value = 'Taller renombrado' WHERE setting_key = 'shop.name'");
    await filas("UPDATE service_orders SET status = 'DIAGNOSTICO' WHERE status = 'RECIBIDO'");
    await filas("UPDATE appointments SET status = 'COMPLETADA' WHERE status = 'PROGRAMADA'");
    await filas('UPDATE maintenance_plans SET target_mileage = 123456 WHERE target_mileage IS NOT NULL');
    await filas('UPDATE parts SET stock = stock + 5, min_stock = min_stock + 1');
    await filas('INSERT INTO terms_acceptances (user_id, terms_version_id) VALUES (?, ?)', [admin.id, version.id]);
    antes = await contenido();
    conteos.terms_acceptances += 1;

    segunda = cargar([confirmar()], entorno(segundas));
  }, ESPERA * 2);

  test('termina sin errores, informa lo existente y no muestra contraseñas', () => {
    expect(`${segunda.status} ${segunda.stderr}`).toBe('0 ');
    expect(segunda.stdout).toMatch(/existentes/i);
    sinMostrar(segunda, { ...segundas });
  });

  test('deja los mismos conteos', async () => {
    expect(await filasPorTabla()).toEqual(conteos);
  });

  test('no deshace los cambios hechos desde el sistema ni reactiva cuentas', async () => {
    expect(await contenido()).toEqual(antes);
    expect((await una("SELECT active FROM users WHERE username = 'recepcion'")).active).toBe(0);
  });

  test.each(CUENTAS)('actualiza la contraseña de %s', async (usuario, variable) => {
    const { password_hash: hash } = await una('SELECT password_hash FROM users WHERE username = ?', [usuario]);

    expect(await bcrypt.compare(segundas[variable], hash)).toBe(true);
    expect(await bcrypt.compare(primeras[variable], hash)).toBe(false);
  });
});
