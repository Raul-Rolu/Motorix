// Comprobación del esquema sobre `motorix_test` (009-despliegue-cumplimiento,
// T015; FR-007, FR-010). Esta suite borra y vuelve a crear las tablas de la base de
// pruebas, y la deja como la encontró (esquema original completo).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { listMigrations } from '../../config/migration-files.js';
import { closePool, getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  credencialesBasePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const guion = path.join(raiz, 'database', 'scripts', 'check-schema.mjs');
let carpeta;
let contador = 0;

const correr = (argumentos, extra = {}) =>
  spawnSync(process.execPath, [guion, ...argumentos], {
    cwd: raiz,
    env: { ...process.env, DB_NAME: nombreBasePruebas(), ...extra },
    encoding: 'utf8',
    timeout: 60000,
  });

/** Ejecuta el script con --salida y devuelve el resultado y el JSON escrito. */
function informe(argumentos = []) {
  contador += 1;
  const salida = path.join(carpeta, `informe-${contador}.json`);
  const resultado = correr(['--sin-env', `--salida=${salida}`, ...argumentos]);
  expect(`${resultado.status} ${resultado.stderr}`).toBe('0 ');
  return { resultado, ruta: salida, json: JSON.parse(readFileSync(salida, 'utf8')) };
}

/** Borra todas las tablas de la base de pruebas. */
async function borrarTablas() {
  const conexion = await getPool().getConnection();
  try {
    const [[{ base }]] = await conexion.query('SELECT DATABASE() AS base');
    if (!base.endsWith('_test')) throw new Error('Solo se borran tablas de una base de pruebas.');
    const [tablas] = await conexion.query(
      'SELECT table_name AS nombre FROM information_schema.tables WHERE table_schema = DATABASE()'
    );
    await conexion.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const { nombre } of tablas) {
      await conexion.query(`DROP TABLE \`${nombre}\``);
    }
    await conexion.query('SET FOREIGN_KEY_CHECKS = 1');
  } finally {
    conexion.release();
  }
}

async function restaurarEsquema() {
  await borrarTablas();
  await closePool();
  await prepararBaseDePruebas();
}

beforeAll(async () => {
  carpeta = mkdtempSync(path.join(tmpdir(), 'motorix-esquema-'));
  await prepararBaseDePruebas();
  await limpiarTablas();
});

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
  rmSync(carpeta, { recursive: true, force: true });
});

describe('informe del esquema', () => {
  test('registra las 23 migraciones y la firma es estable entre dos corridas', () => {
    const primera = informe();
    const segunda = informe();
    expect(primera.json.migraciones).toHaveLength(23);
    expect(Object.keys(primera.json.esquema.tablas).length).toBeGreaterThanOrEqual(22);
    expect(segunda.json.esquema).toEqual(primera.json.esquema);
    expect(primera.resultado.stdout).toContain(`Base: ${nombreBasePruebas()}`);
    expect(primera.resultado.stdout).toContain('Migraciones registradas: 23');
  });

  test('--conteos cuenta las filas por tabla', async () => {
    await getPool().query("INSERT INTO clients (full_name, phone) VALUES ('Cliente de prueba', '5500000000')");
    const { json } = informe(['--conteos']);
    expect(json.conteos.clients).toBe(1);
    expect(json.conteos.vehicles).toBe(0);
    await limpiarTablas();
  });

  test('--huellas es estable sin cambios y varía al actualizar una fila sin variar los conteos', async () => {
    const [alta] = await getPool().query(
      "INSERT INTO clients (full_name, phone) VALUES ('Cliente de prueba', '5500000000')"
    );
    const antes = informe(['--conteos', '--huellas']).json;
    expect(informe(['--conteos', '--huellas']).json.huellas).toEqual(antes.huellas);

    await getPool().query("UPDATE clients SET phone = '5511111111' WHERE id = ?", [alta.insertId]);
    const despues = informe(['--conteos', '--huellas']).json;
    expect(despues.conteos).toEqual(antes.conteos);
    expect(despues.huellas.clients).not.toBe(antes.huellas.clients);
    expect(despues.huellas.users).toBe(antes.huellas.users);
    expect(JSON.stringify(despues)).not.toContain('5511111111');
    await limpiarTablas();
  });

  test('--probar-restricciones comprueba cada llave foránea y CHECK sin dejar filas', () => {
    const { json } = informe(['--probar-restricciones', '--conteos']);
    const pruebas = json.pruebasDeRestricciones;
    expect(pruebas.filter((p) => p.tipo === 'FK')).toHaveLength(35);
    expect(pruebas.filter((p) => p.tipo === 'CHECK')).toHaveLength(12);
    expect(pruebas.filter((p) => p.resultado !== 'se cumple')).toEqual([]);
    const conFilas = Object.entries(json.conteos).filter(([tabla, filas]) => tabla !== 'schema_migrations' && filas > 0);
    expect(conFilas).toEqual([]);
  });

  test('--probar-restricciones se rechaza fuera de una base de pruebas, sin conectarse', () => {
    const resultado = correr(['--sin-env', '--probar-restricciones'], {
      DB_NAME: 'motorix',
      DB_HOST: 'servidor.motorix.invalid',
    });
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('_test');
    expect(resultado.stderr).not.toContain('ENOTFOUND');
  });
});

describe('comparación', () => {
  test('--comparar termina bien con firmas iguales y falla ante una columna distinta', () => {
    const { json, ruta } = informe();
    const iguales = correr([`--comparar=${ruta}`, `--con=${ruta}`]);
    expect(iguales.status).toBe(0);

    delete json.esquema.tablas.clients.columnas.phone;
    const otra = path.join(carpeta, 'alterada.json');
    writeFileSync(otra, JSON.stringify(json));
    const distintas = correr([`--comparar=${ruta}`, `--con=${otra}`]);
    expect(distintas.status).not.toBe(0);
    expect(`${distintas.stdout}${distintas.stderr}`).toContain('clients.phone');
  });
});

describe('bases vacías y variantes', () => {
  afterAll(async () => {
    await restaurarEsquema();
  });

  test('funciona sobre una base vacía', async () => {
    await borrarTablas();
    const { json } = informe(['--conteos', '--huellas']);
    expect(json.migraciones).toEqual([]);
    expect(json.esquema.tablas).toEqual({});
  });

  test('las variantes TiDB producen en MySQL el mismo esquema que los originales', async () => {
    await restaurarEsquema();
    const originales = informe().ruta;

    await borrarTablas();
    const conexion = await mysql.createConnection({
      ...credencialesBasePruebas(),
      database: nombreBasePruebas(),
      multipleStatements: true,
    });
    try {
      await conexion.query(
        'CREATE TABLE schema_migrations (id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, filename VARCHAR(255) NOT NULL UNIQUE, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)'
      );
      const lista = listMigrations({ version: 'forzada-TiDB' });
      expect(lista.filter((m) => m.variant)).toHaveLength(3);
      for (const migracion of lista) {
        await conexion.query(readFileSync(migracion.path, 'utf8'));
        await conexion.query('INSERT INTO schema_migrations (filename) VALUES (?)', [migracion.name]);
      }
    } finally {
      await conexion.end();
    }
    const conVariantes = informe().ruta;
    const comparacion = correr([`--comparar=${originales}`, `--con=${conVariantes}`]);
    expect(`${comparacion.status} ${comparacion.stderr}`).toBe('0 ');
  });
});
