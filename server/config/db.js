/**
 * Pool de conexiones a MySQL o una base compatible (T009, research D2).
 *
 * Único punto de acceso a la base de datos: solo el backend se conecta; el
 * frontend NUNCA se conecta directamente (Principio III). La configuración
 * viene exclusivamente de variables de entorno (ver `db-options.js`).
 */
import mysql from 'mysql2/promise';
import { POOL_SETTINGS, applySessionTimeZone, getConnectionOptions } from './db-options.js';

let pool = null;

/**
 * Devuelve el pool de conexiones, creándolo si es necesario.
 * Usa DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME y DB_SSL del entorno, y cada
 * conexión toma la zona horaria del proceso.
 */
export function getPool() {
  if (pool) {
    return pool;
  }
  pool = applySessionTimeZone(
    mysql.createPool({
      ...getConnectionOptions(),
      ...POOL_SETTINGS,
      waitForConnections: true,
      connectionLimit: 10,
      namedPlaceholders: false,
    })
  );
  return pool;
}

/** Reemplaza el pool activo (útil para las pruebas contra motorix_test). */
export function setPool(newPool) {
  pool = newPool;
}

/** Cierra el pool si existe (uso en pruebas y apagado ordenado). */
export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
