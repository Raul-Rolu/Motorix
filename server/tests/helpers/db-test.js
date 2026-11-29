/**
 * Infraestructura de pruebas: base `motorix_test` (T019, Principio VII).
 *
 * Crea la base de prueba si no existe, aplica las migraciones reales del
 * repositorio y expone utilidades para limpiar las tablas entre suites.
 * Las pruebas SIEMPRE corren contra `motorix_test`, nunca contra la base
 * principal: toda operación se detiene si el nombre de la base no termina en
 * `_test` (009-despliegue-cumplimiento, T026).
 */
import { readFileSync } from 'node:fs';
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { setPool, closePool } from '../../config/db.js';
import { POOL_SETTINGS, applySessionTimeZone, getConnectionOptions } from '../../config/db-options.js';
import { listMigrations, readServerVersion } from '../../config/migration-files.js';

/** Detiene cualquier operación sobre una base que no sea de pruebas. */
function exigirBaseDePruebas(base) {
  if (!String(base ?? '').endsWith('_test')) {
    throw new Error(
      `Operación detenida: la base de pruebas debe terminar en "_test" (configurada: "${base ?? ''}").`
    );
  }
}

/** Opciones de conexión sin base seleccionada (incluyen TLS con `DB_SSL=true`). */
export function credencialesBasePruebas() {
  const { database, ...credenciales } = getConnectionOptions();
  return credenciales;
}

export function nombreBasePruebas() {
  const base = process.env.DB_TEST_NAME ?? 'motorix_test';
  exigirBaseDePruebas(base);
  return base;
}

/** Crea la base de pruebas (si falta) y aplica todas las migraciones reales. */
export async function prepararBaseDePruebas() {
  const base = nombreBasePruebas();
  const credenciales = credencialesBasePruebas();

  const conexion = await mysql.createConnection(credenciales);
  try {
    await conexion.query(
      `CREATE DATABASE IF NOT EXISTS \`${base}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await conexion.end();
  }

  // multipleStatements: cada archivo .sql contiene varias sentencias
  // (CREATE TABLE + CREATE INDEX), igual que el runner database/scripts.
  // Misma zona horaria y mismos ajustes de pool que el servidor (T035).
  const poolPruebas = applySessionTimeZone(
    mysql.createPool({
      ...credenciales,
      ...POOL_SETTINGS,
      database: base,
      multipleStatements: true,
    })
  );

  // Registro idempotente de migraciones, igual que apply-migrations.mjs:
  // solo se aplican las que faltan (los CREATE INDEX no son repetibles).
  await poolPruebas.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const [aplicadas] = await poolPruebas.query(
    'SELECT filename FROM schema_migrations'
  );
  const yaAplicadas = new Set(aplicadas.map((fila) => fila.filename));

  const migraciones = listMigrations({ version: await readServerVersion(poolPruebas) });
  for (const migracion of migraciones) {
    if (yaAplicadas.has(migracion.name)) {
      continue;
    }
    const sql = readFileSync(migracion.path, 'utf8');
    await poolPruebas.query(sql);
    await poolPruebas.query(
      'INSERT INTO schema_migrations (filename) VALUES (?)',
      [migracion.name]
    );
  }

  // Las suites de pruebas usan este pool en lugar del pool de desarrollo.
  setPool(poolPruebas);
  return poolPruebas;
}

/** Vacía las tablas del sprint entre suites (orden respetando llaves foráneas). */
export async function limpiarTablas() {
  const { getPool } = await import('../../config/db.js');
  const pool = getPool();
  const [actual] = await pool.query('SELECT DATABASE() AS base');
  exigirBaseDePruebas(actual[0]?.base);
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  await pool.query('DELETE FROM order_entries');
  await pool.query('DELETE FROM order_services');
  await pool.query('DELETE FROM order_labor');
  // Sprint 3: tablas nuevas, hijas antes que sus referenciadas.
  await pool.query('DELETE FROM order_parts');
  await pool.query('DELETE FROM inventory_movements');
  await pool.query('DELETE FROM maintenance_plans');
  await pool.query('DELETE FROM parts');
  // Sprint 4: pagos y tickets, antes de sus referenciadas.
  await pool.query('DELETE FROM payments');
  await pool.query('DELETE FROM tickets');
  // Sprint 6: lecturas de avisos y avisos a clientes, antes de users y clients.
  await pool.query('DELETE FROM notification_reads');
  await pool.query('DELETE FROM client_notices');
  // Sprint 7 (008, bloque P1): catálogo de tipos de servicio y configuración.
  // `order_services` ya se vació arriba; `settings` referencia a `users`.
  await pool.query('DELETE FROM service_types');
  await pool.query('DELETE FROM settings');
  // Sprint 7 (008, bloque P2): bitácora y términos, antes de `users` (las tres
  // tablas referencian usuarios; las aceptaciones también las versiones).
  await pool.query('DELETE FROM audit_log');
  await pool.query('DELETE FROM terms_acceptances');
  await pool.query('DELETE FROM terms_versions');
  await pool.query('DELETE FROM service_orders');
  await pool.query('DELETE FROM appointments');
  await pool.query('DELETE FROM vehicles');
  await pool.query('DELETE FROM clients');
  await pool.query('DELETE FROM users');
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
}

/** Cierra el pool de pruebas (llamar al final de la suite). */
export async function cerrarBaseDePruebas() {
  await closePool();
}
