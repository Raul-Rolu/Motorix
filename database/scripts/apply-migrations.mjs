#!/usr/bin/env node
/**
 * Runner idempotente de migraciones (T006, research D8).
 *
 * Aplica los scripts SQL de `database/migrations/` en orden numérico, los registra
 * en la tabla `schema_migrations` y omite los ya aplicados. Puede ejecutarse
 * tantas veces como sea necesario sin volver a aplicar lo ya aplicado. En TiDB usa
 * las variantes de `database/migrations/tidb/` y las registra con el nombre
 * original (009-despliegue-cumplimiento).
 *
 * Uso (desde la raíz del repo; requiere `npm ci` en server/):
 *   node database/scripts/apply-migrations.mjs [--sin-env]
 *
 * `--sin-env` no carga server/.env (para usar `node --env-file=…`).
 */
import { readFile } from 'node:fs/promises';
import { listMigrations, readServerVersion } from '../../server/config/migration-files.js';
import { connect, describeTarget, loadEnvironment, parseArgs, requireDatabaseEnv, runCli } from './cli.mjs';

runCli('Error al aplicar migraciones', async () => {
  const argumentos = parseArgs(process.argv.slice(2), { flags: ['sin-env'] });
  await loadEnvironment(argumentos['sin-env']);
  requireDatabaseEnv();
  console.log(describeTarget());

  const connection = await connect(process.env, { multipleStatements: true });
  try {
    // Registro de migraciones aplicadas (idempotente).
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const [appliedRows] = await connection.query('SELECT filename FROM schema_migrations');
    const applied = new Set(appliedRows.map((row) => row.filename));
    const migrations = listMigrations({ version: await readServerVersion(connection) });

    if (migrations.length === 0) {
      console.log('No hay scripts de migración en database/migrations/.');
      return;
    }

    let count = 0;
    const variants = [];
    for (const migration of migrations) {
      if (applied.has(migration.name)) {
        console.log(`Omitida (ya aplicada): ${migration.name}`);
        continue;
      }
      const suffix = migration.variant ? ' (variante TiDB)' : '';
      try {
        await connection.query(await readFile(migration.path, 'utf8'));
      } catch (error) {
        throw new Error(
          `falló ${migration.name}${suffix} y no quedó registrada: ${error.message}. ` +
            'No repita la migración sobre esta base: siga «Si una migración falla a la mitad» de la guía.'
        );
      }
      await connection.query('INSERT INTO schema_migrations (filename) VALUES (?)', [migration.name]);
      console.log(`Migración aplicada: ${migration.name}${suffix}`);
      count += 1;
      if (migration.variant) variants.push(migration.name);
    }

    console.log(`Aplicadas ahora: ${count}. Con variante TiDB: ${variants.join(', ') || 'ninguna'}.`);
    console.log('Migraciones al día.');
  } finally {
    await connection.end();
  }
});
