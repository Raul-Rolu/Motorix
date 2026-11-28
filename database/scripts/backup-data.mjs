#!/usr/bin/env node
/**
 * Respaldo y restauración de los datos (009-despliegue-cumplimiento, T025;
 * contrato `contracts/scripts.md`).
 *
 * Exporta las filas de todas las tablas (menos `schema_migrations`) como
 * sentencias INSERT, una por línea, y comprueba el archivo contra la base. Restaura
 * solo sobre una base migrada y sin filas. El archivo contiene datos personales y
 * hashes de contraseñas: no se versiona ni se comparte.
 *
 * Uso:
 *   node database/scripts/backup-data.mjs [--sin-env] --salida=<archivo.sql>
 *   node database/scripts/backup-data.mjs [--sin-env] --restaurar=<archivo.sql> --confirmar=<base>
 */
import { readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { listMigrations } from '../../server/config/migration-files.js';
import {
  connect,
  describeTarget,
  loadEnvironment,
  parseArgs,
  repoRoot,
  requireDatabaseEnv,
  runCli,
} from './cli.mjs';

const HEADER = '-- Motorix: respaldo de datos';
const FOOTER = '-- fin del respaldo';
const INSERT_LINE = /^INSERT INTO `([A-Za-z0-9_]+)` \(.*\) VALUES \(.*\);$/;

const quote = (name) => `\`${name.replaceAll('`', '``')}\``;

function assertOutsideRepository(target) {
  const relative = path.relative(repoRoot, target);
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    throw new Error('El respaldo no puede guardarse dentro del repositorio: elija una carpeta externa.');
  }
}

async function dataTables(connection) {
  const [rows] = await connection.query(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME <> 'schema_migrations'
     ORDER BY TABLE_NAME`
  );
  return rows.map((row) => row.name);
}

async function countRows(connection, tables) {
  const counts = {};
  for (const table of tables) {
    const [rows] = await connection.query(`SELECT COUNT(*) AS total FROM ${quote(table)}`);
    counts[table] = Number(rows[0].total);
  }
  return counts;
}

/** Filas por tabla según las líneas del archivo. */
function countLines(content) {
  const counts = {};
  for (const line of content.split('\n')) {
    const match = line.match(INSERT_LINE);
    if (match) counts[match[1]] = (counts[match[1]] ?? 0) + 1;
  }
  return counts;
}

const sameCounts = (expected, actual) =>
  Object.entries(expected).every(([table, total]) => (actual[table] ?? 0) === total) &&
  Object.keys(actual).every((table) => table in expected);

async function primaryKey(connection, table) {
  const [rows] = await connection.query(
    `SELECT COLUMN_NAME AS name FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = 'PRIMARY' ORDER BY SEQ_IN_INDEX`,
    [table]
  );
  return rows.map((row) => row.name);
}

async function exportData(output) {
  const target = path.resolve(output);
  assertOutsideRepository(target);
  // Las fechas se conservan como texto, sin conversión de zona horaria.
  const connection = await connect(process.env, { dateStrings: true });
  try {
    await connection.query('START TRANSACTION');
    const tables = await dataTables(connection);
    if (tables.length === 0) throw new Error('La base no tiene tablas que exportar.');
    const lines = [HEADER, `-- base: ${process.env.DB_NAME}`, `-- fecha: ${new Date().toISOString()}`, 'SET FOREIGN_KEY_CHECKS = 0;'];
    for (const table of tables) {
      const key = await primaryKey(connection, table);
      const order = key.length > 0 ? ` ORDER BY ${key.map(quote).join(', ')}` : '';
      const [rows, fields] = await connection.query(`SELECT * FROM ${quote(table)}${order}`);
      const columns = fields.map((field) => field.name);
      for (const row of rows) {
        const values = columns.map((column) => connection.escape(row[column])).join(', ');
        lines.push(`INSERT INTO ${quote(table)} (${columns.map(quote).join(', ')}) VALUES (${values});`);
      }
    }
    lines.push('SET FOREIGN_KEY_CHECKS = 1;', FOOTER, '');

    try {
      await writeFile(target, lines.join('\n'), { encoding: 'utf8', flag: 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('El archivo ya existe: no se sobrescribe. Elija otro nombre.');
      throw error;
    }

    const written = await readFile(target, 'utf8');
    const expected = await countRows(connection, tables);
    if (!written.trimEnd().endsWith(FOOTER) || !sameCounts(expected, countLines(written))) {
      await unlink(target);
      throw new Error('El archivo no coincide con la base: el respaldo se descartó. No borre nada.');
    }
    await connection.query('COMMIT');

    for (const [table, total] of Object.entries(expected)) console.log(`  ${table}: ${total}`);
    const sum = Object.values(expected).reduce((a, b) => a + b, 0);
    console.log(`Respaldo comprobado: ${sum} filas en ${tables.length} tablas.`);
    console.log('El archivo contiene datos y hashes de contraseñas: no lo versione ni lo comparta.');
  } finally {
    await connection.end();
  }
}

/** Sentencias del archivo, tras comprobar que no contiene nada ajeno al respaldo. */
function readStatements(content) {
  const lines = content.replace(/\r/g, '').split('\n').filter((line) => line !== '');
  if (lines[0] !== HEADER || lines.at(-1) !== FOOTER) {
    throw new Error('El archivo no es un respaldo completo de Motorix.');
  }
  const statements = lines.filter((line) => !line.startsWith('--'));
  const allowed = (line) => INSERT_LINE.test(line) || /^SET FOREIGN_KEY_CHECKS = [01];$/.test(line);
  if (!statements.every(allowed)) {
    throw new Error('El archivo contiene sentencias ajenas al respaldo: no se ejecuta ninguna.');
  }
  return statements.filter((line) => INSERT_LINE.test(line));
}

async function restoreData(input) {
  const content = await readFile(input, 'utf8');
  const statements = readStatements(content);
  const connection = await connect(process.env, { dateStrings: true });
  try {
    const tables = await dataTables(connection);
    const [migrations] = await connection.query('SELECT COUNT(*) AS total FROM schema_migrations').catch(() => [[{ total: 0 }]]);
    if (Number(migrations[0].total) !== listMigrations().length) {
      throw new Error('La base debe tener aplicadas todas las migraciones antes de restaurar.');
    }
    const current = await countRows(connection, tables);
    if (Object.values(current).some((total) => total > 0)) {
      throw new Error('La base debe estar vacía (sin filas) para restaurar.');
    }

    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    await connection.query('START TRANSACTION');
    try {
      for (const statement of statements) await connection.query(statement);
      const expected = countLines(content);
      const restored = await countRows(connection, tables);
      if (!tables.every((table) => restored[table] === (expected[table] ?? 0))) {
        throw new Error('Las filas restauradas no coinciden con el archivo.');
      }
      await connection.query('COMMIT');
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    } finally {
      await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    }
    console.log(`Restauración comprobada: ${statements.length} filas.`);
  } finally {
    await connection.end();
  }
}

runCli('Error de respaldo', async () => {
  const argumentos = parseArgs(process.argv.slice(2), {
    flags: ['sin-env'],
    values: ['salida', 'restaurar', 'confirmar'],
  });
  if (Boolean(argumentos.salida) === Boolean(argumentos.restaurar)) {
    throw new Error('Indique --salida=<archivo.sql> para respaldar o --restaurar=<archivo.sql> para recuperar.');
  }
  await loadEnvironment(argumentos['sin-env']);
  requireDatabaseEnv();
  console.log(describeTarget());

  if (argumentos.salida) {
    await exportData(argumentos.salida);
    return;
  }
  if (argumentos.confirmar !== process.env.DB_NAME) {
    throw new Error('Para restaurar confirme la base de destino con --confirmar=<nombre de la base>.');
  }
  await restoreData(argumentos.restaurar);
});
