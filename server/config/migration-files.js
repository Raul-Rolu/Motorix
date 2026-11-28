/**
 * Lista de migraciones y elección de variantes (009-despliegue-cumplimiento, T018;
 * FR-007, FR-008, research R-02).
 *
 * Los originales viven en `database/migrations/` y no se editan. Si el servidor es
 * TiDB y existe un archivo con el mismo nombre en `database/migrations/tidb/`, se
 * ejecuta esa variante, pero la migración se registra siempre con el nombre
 * original.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIRECTORY = path.join(__dirname, '..', '..', 'database', 'migrations');

/** ¿La versión que informa el servidor corresponde a TiDB? */
export function isTiDB(version) {
  return /tidb/i.test(String(version ?? ''));
}

/** Versión del servidor según `SELECT VERSION()`. */
export async function readServerVersion(connection) {
  const [rows] = await connection.query('SELECT VERSION() AS version');
  return rows[0].version;
}

/**
 * Migraciones en orden numérico.
 * @returns {{ name: string, path: string, variant: boolean }[]}
 */
export function listMigrations({ version, directory = DEFAULT_DIRECTORY } = {}) {
  const useVariants = isTiDB(version);
  return readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b))
    .map((name) => {
      const variantPath = path.join(directory, 'tidb', name);
      const variant = useVariants && existsSync(variantPath);
      return { name, path: variant ? variantPath : path.join(directory, name), variant };
    });
}
