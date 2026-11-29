// Exportación y restauración de datos sobre `motorix_test`
// (009-despliegue-cumplimiento, T015; restricción «con respaldo previo»).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NOMBRE_DIFICIL = "O'Brien \"Ñandú\" \\ línea 1\nlínea 2; DROP TABLE clients";
let carpeta;

const correr = (guion, argumentos) =>
  spawnSync(process.execPath, [path.join(raiz, 'database', 'scripts', guion), ...argumentos], {
    cwd: raiz,
    env: { ...process.env, DB_NAME: nombreBasePruebas() },
    encoding: 'utf8',
    timeout: 60000,
  });

const respaldar = (...argumentos) => correr('backup-data.mjs', ['--sin-env', ...argumentos]);
const restaurar = (archivo, confirmacion = nombreBasePruebas()) =>
  respaldar(`--restaurar=${archivo}`, `--confirmar=${confirmacion}`);

function huellas() {
  const salida = path.join(carpeta, `huellas-${Date.now()}-${Math.random()}.json`);
  const resultado = correr('check-schema.mjs', ['--sin-env', '--conteos', '--huellas', `--salida=${salida}`]);
  expect(resultado.status).toBe(0);
  const { huellas: valores, conteos } = JSON.parse(readFileSync(salida, 'utf8'));
  delete valores.schema_migrations;
  delete conteos.schema_migrations;
  return { huellas: valores, conteos };
}

async function sembrar() {
  const pool = getPool();
  const [usuario] = await pool.query(
    "INSERT INTO users (username, email, password_hash, full_name, role) VALUES ('respaldo', 'respaldo@ejemplo.com', '!', 'Cuenta de Respaldo', 'ADMIN')"
  );
  const [cliente] = await pool.query('INSERT INTO clients (full_name, phone, notes) VALUES (?, ?, NULL)', [
    NOMBRE_DIFICIL,
    '5500000000',
  ]);
  const [vehiculo] = await pool.query(
    "INSERT INTO vehicles (client_id, plates, brand, model, year) VALUES (?, 'RSP-000-A', 'Marca', 'Modelo', 2020)",
    [cliente.insertId]
  );
  await pool.query(
    "INSERT INTO appointments (client_id, vehicle_id, appointment_date, appointment_time, reason, created_by) VALUES (?, ?, '2026-11-30', '09:30:00', 'Revisión', ?)",
    [cliente.insertId, vehiculo.insertId, usuario.insertId]
  );
  await pool.query("INSERT INTO parts (name, code, stock, sale_price) VALUES ('Filtro', 'RSP-1', 3, 120.50)");
  await pool.query("INSERT INTO settings (setting_key, setting_value) VALUES ('shop.name', 'Taller de Ejemplo')");
}

beforeAll(async () => {
  carpeta = mkdtempSync(path.join(tmpdir(), 'motorix-respaldo-'));
  await prepararBaseDePruebas();
});

beforeEach(async () => {
  await limpiarTablas();
  await sembrar();
});

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
  rmSync(carpeta, { recursive: true, force: true });
});

describe('exportación', () => {
  test('exporta, informa filas por tabla sin mostrar datos y se restaura con las mismas huellas', async () => {
    const archivo = path.join(carpeta, 'completo.sql');
    const antes = huellas();

    const exportacion = respaldar(`--salida=${archivo}`);
    expect(`${exportacion.status} ${exportacion.stderr}`).toBe('0 ');
    expect(exportacion.stdout).toContain('clients: 1');
    expect(exportacion.stdout).not.toContain('Brien');
    expect(readFileSync(archivo, 'utf8')).toContain('INSERT INTO `clients`');

    await limpiarTablas();
    const vuelta = restaurar(archivo);
    expect(`${vuelta.status} ${vuelta.stderr}`).toBe('0 ');
    expect(huellas()).toEqual(antes);
    const [[cliente]] = await getPool().query('SELECT full_name FROM clients');
    expect(cliente.full_name).toBe(NOMBRE_DIFICIL);
  });

  test('rechaza una ruta dentro del repositorio y no crea el archivo', () => {
    const archivo = path.join(raiz, 'respaldo-no-permitido.sql');
    const resultado = respaldar(`--salida=${archivo}`);
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('repositorio');
    expect(existsSync(archivo)).toBe(false);
  });

  test('no sobrescribe un archivo existente', () => {
    const archivo = path.join(carpeta, 'existente.sql');
    writeFileSync(archivo, 'contenido previo');
    expect(respaldar(`--salida=${archivo}`).status).not.toBe(0);
    expect(readFileSync(archivo, 'utf8')).toBe('contenido previo');
  });
});

describe('restauración', () => {
  const exportar = (nombre) => {
    const archivo = path.join(carpeta, nombre);
    expect(respaldar(`--salida=${archivo}`).status).toBe(0);
    return archivo;
  };

  test('se rechaza sobre una base con filas', () => {
    const resultado = restaurar(exportar('con-filas.sql'));
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('vacía');
  });

  test('exige --confirmar con el nombre de la base', async () => {
    const archivo = exportar('sin-confirmar.sql');
    await limpiarTablas();
    expect(respaldar(`--restaurar=${archivo}`).status).not.toBe(0);
    expect(restaurar(archivo, 'otra_test').status).not.toBe(0);
    const [[{ total }]] = await getPool().query('SELECT COUNT(*) AS total FROM clients');
    expect(total).toBe(0);
  });

  test('rechaza un archivo con sentencias ajenas sin ejecutar ninguna', async () => {
    const archivo = exportar('alterado.sql');
    writeFileSync(archivo, `${readFileSync(archivo, 'utf8')}DROP TABLE clients;\n`);
    await limpiarTablas();
    const resultado = restaurar(archivo);
    expect(resultado.status).not.toBe(0);
    const [[{ total }]] = await getPool().query('SELECT COUNT(*) AS total FROM clients');
    expect(total).toBe(0);
  });
});
