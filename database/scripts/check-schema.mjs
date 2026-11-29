#!/usr/bin/env node
/**
 * Informe y comparación del esquema (009-despliegue-cumplimiento, T025; FR-007,
 * FR-010; contrato `contracts/scripts.md`). Solo lee, salvo `--probar-restricciones`,
 * que trabaja dentro de una transacción revertida y solo en bases `_test`.
 *
 * Uso:
 *   node database/scripts/check-schema.mjs [--sin-env] [--conteos] [--huellas]
 *        [--probar-restricciones] [--salida=<archivo.json>]
 *   node database/scripts/check-schema.mjs --comparar=<a.json> --con=<b.json>
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { isTiDB, readServerVersion } from '../../server/config/migration-files.js';
import {
  connect,
  describeTarget,
  isTestDatabase,
  loadEnvironment,
  parseArgs,
  requireDatabaseEnv,
  runCli,
} from './cli.mjs';
import { probeConstraints } from './constraint-probes.mjs';
import { buildSignature, compareSignatures } from './schema-signature.mjs';

const quote = (name) => `\`${name.replaceAll('`', '``')}\``;

async function readSchema(connection, tidb) {
  const query = async (sql) => (await connection.query(sql))[0];
  const tables = await query(
    `SELECT TABLE_NAME AS table_name, TABLE_COLLATION AS table_collation FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`
  );
  const columns = await query(
    `SELECT TABLE_NAME AS table_name, COLUMN_NAME AS column_name, COLUMN_TYPE AS column_type,
            IS_NULLABLE AS is_nullable, COLUMN_DEFAULT AS column_default, EXTRA AS extra,
            COLLATION_NAME AS collation_name
     FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()`
  );
  const indexes = await query(
    `SELECT TABLE_NAME AS table_name, INDEX_NAME AS index_name, NON_UNIQUE AS non_unique,
            SEQ_IN_INDEX AS seq_in_index, COLUMN_NAME AS column_name
     FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()`
  );
  const foreignKeys = await query(
    `SELECT k.TABLE_NAME AS table_name, k.CONSTRAINT_NAME AS constraint_name, k.COLUMN_NAME AS column_name,
            k.ORDINAL_POSITION AS ordinal_position, k.REFERENCED_TABLE_NAME AS referenced_table_name,
            k.REFERENCED_COLUMN_NAME AS referenced_column_name, r.DELETE_RULE AS delete_rule,
            r.UPDATE_RULE AS update_rule
     FROM information_schema.KEY_COLUMN_USAGE k
     LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r
       ON r.CONSTRAINT_SCHEMA = k.TABLE_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME
      AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
     WHERE k.TABLE_SCHEMA = DATABASE() AND k.REFERENCED_TABLE_NAME IS NOT NULL`
  );
  let checks;
  try {
    checks = await query(
      tidb
        ? `SELECT TABLE_NAME AS table_name, CONSTRAINT_NAME AS constraint_name
           FROM information_schema.TIDB_CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`
        : `SELECT TABLE_NAME AS table_name, CONSTRAINT_NAME AS constraint_name
           FROM information_schema.TABLE_CONSTRAINTS
           WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK'`
    );
  } catch (error) {
    if (!tidb) throw error;
    console.log(`Aviso: esta versión de TiDB no permitió leer los CHECK (${error.code ?? error.errno}).`);
    checks = [];
  }
  return buildSignature({ tables, columns, indexes, foreignKeys, checks });
}

async function checksEnforced(connection, tidb) {
  if (!tidb) return true;
  try {
    const [rows] = await connection.query('SELECT @@tidb_enable_check_constraint AS valor');
    return ['1', 'ON'].includes(String(rows[0].valor).toUpperCase());
  } catch {
    // Sin la variable, esta versión no hace cumplir los CHECK.
    return false;
  }
}

async function countRows(connection, tables) {
  const counts = {};
  for (const table of tables) {
    const [rows] = await connection.query(`SELECT COUNT(*) AS total FROM ${quote(table)}`);
    counts[table] = Number(rows[0].total);
  }
  return counts;
}

/** SHA-256 del contenido de cada tabla, ordenado por su llave primaria. Nunca el contenido. */
async function hashTables(connection, schema) {
  const hashes = {};
  for (const [table, definition] of Object.entries(schema.tablas)) {
    const primary = definition.indices.find((index) => index.nombre === 'PRIMARY');
    const columns = Object.keys(definition.columnas);
    const order = (primary?.columnas ?? columns).map(quote).join(', ');
    const [rows] = await connection.query(`SELECT ${columns.map(quote).join(', ')} FROM ${quote(table)} ORDER BY ${order}`);
    const hash = createHash('sha256');
    for (const row of rows) hash.update(`${JSON.stringify(columns.map((column) => row[column]))}\n`);
    hashes[table] = hash.digest('hex');
  }
  return hashes;
}

async function compareFiles(firstPath, secondPath) {
  const read = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^﻿/, ''));
  const [first, second] = [await read(firstPath), await read(secondPath)];
  const { differences, accepted } = compareSignatures(first, second);
  console.log(`Migraciones registradas: ${first.migraciones.length} y ${second.migraciones.length}.`);
  if (JSON.stringify(first.migraciones) !== JSON.stringify(second.migraciones)) {
    differences.push('La lista de migraciones registradas no coincide.');
  }
  console.log(`Diferencias aceptadas: ${accepted.length}`);
  for (const line of accepted) console.log(`  - ${line}`);
  if (differences.length > 0) {
    console.error(`Diferencias NO aceptadas: ${differences.length}`);
    for (const line of differences) console.error(`  - ${line}`);
    process.exitCode = 1;
    return;
  }
  console.log('Los esquemas son equivalentes.');
}

runCli('Error al comprobar el esquema', async () => {
  const argumentos = parseArgs(process.argv.slice(2), {
    flags: ['sin-env', 'conteos', 'huellas', 'probar-restricciones'],
    values: ['salida', 'comparar', 'con'],
  });

  if (argumentos.comparar !== undefined || argumentos.con !== undefined) {
    if (!argumentos.comparar || !argumentos.con) {
      throw new Error('Para comparar indique los dos archivos: --comparar=<a.json> --con=<b.json>.');
    }
    await compareFiles(argumentos.comparar, argumentos.con);
    return;
  }

  await loadEnvironment(argumentos['sin-env']);
  requireDatabaseEnv();
  console.log(describeTarget());
  if (argumentos['probar-restricciones'] && !isTestDatabase(process.env.DB_NAME)) {
    throw new Error('--probar-restricciones solo se permite sobre una base de pruebas (nombre terminado en _test).');
  }

  const connection = await connect(process.env, { dateStrings: true });
  try {
    const version = await readServerVersion(connection);
    const tidb = isTiDB(version);
    const schema = await readSchema(connection, tidb);
    const tables = Object.keys(schema.tablas);
    const protocol = connection.connection.stream?.getProtocol?.() ?? null;
    let migrations = [];
    if (tables.includes('schema_migrations')) {
      const [rows] = await connection.query('SELECT filename FROM schema_migrations ORDER BY filename');
      migrations = rows.map((row) => row.filename);
    }
    const report = {
      servidor: { version, tidb, checksEnforced: await checksEnforced(connection, tidb), tls: protocol },
      migraciones: migrations,
      esquema: schema,
    };
    const total = (key) => Object.values(schema.tablas).reduce((sum, table) => sum + table[key].length, 0);
    console.log(`Servidor: ${tidb ? 'TiDB' : 'MySQL'} ${version}`);
    console.log(`Cifrado de la conexión: ${protocol ? `activo (${protocol})` : 'sin TLS'}`);
    if (tidb) console.log(`CHECK activados: ${report.servidor.checksEnforced ? 'sí' : 'no'}`);
    console.log(`Migraciones registradas: ${migrations.length}`);
    console.log(`Tablas: ${tables.length} | Llaves foráneas: ${total('llavesForaneas')} | CHECK: ${total('checks')}`);

    if (argumentos.conteos) {
      report.conteos = await countRows(connection, tables);
      for (const [table, rows] of Object.entries(report.conteos)) console.log(`  ${table}: ${rows}`);
    }
    if (argumentos.huellas) {
      report.huellas = await hashTables(connection, schema);
      console.log(`Huellas calculadas: ${Object.keys(report.huellas).length} tablas.`);
    }
    if (argumentos['probar-restricciones']) {
      report.pruebasDeRestricciones = await probeConstraints(connection);
      const failed = report.pruebasDeRestricciones.filter((item) => item.resultado !== 'se cumple');
      console.log(`Restricciones probadas: ${report.pruebasDeRestricciones.length}. Que no se cumplen o no se pudieron comprobar: ${failed.length}`);
      for (const item of failed) console.log(`  - ${item.tipo} ${item.tabla}.${item.nombre}: ${item.resultado}`);
    }
    if (argumentos.salida) {
      await writeFile(argumentos.salida, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
      console.log('Informe guardado.');
    }
  } finally {
    await connection.end();
  }
});
