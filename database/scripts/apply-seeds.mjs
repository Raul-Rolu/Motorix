#!/usr/bin/env node
/**
 * Runner idempotente de seeds (T007, FR-012).
 *
 * Ejecuta los scripts SQL de `database/seeds/` en orden numérico. Los seeds usan
 * claves únicas y `INSERT ... ON DUPLICATE KEY UPDATE`, por lo que pueden
 * re-ejecutarse sin duplicar registros. La base nunca queda vacía tras la
 * instalación inicial.
 *
 * Son datos de EJEMPLO con contraseñas publicadas: con `DB_SSL=true` (una base
 * alojada) solo se permiten sobre una base de pruebas (009-despliegue-cumplimiento,
 * FR-030).
 *
 * Uso (requiere `npm ci` en server/):
 *   node database/scripts/apply-seeds.mjs [--sin-env] [--hasta=NNN]
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  connect,
  describeTarget,
  isTestDatabase,
  loadEnvironment,
  parseArgs,
  requireDatabaseEnv,
  runCli,
  selectSeeds,
} from './cli.mjs';

const seedsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seeds');

runCli('Error al aplicar seeds', async () => {
  const argumentos = parseArgs(process.argv.slice(2), { flags: ['sin-env'], values: ['hasta'] });
  await loadEnvironment(argumentos['sin-env']);
  requireDatabaseEnv();
  console.log(describeTarget());

  if (process.env.DB_SSL === 'true' && !isTestDatabase(process.env.DB_NAME)) {
    throw new Error(
      'Los seeds de ejemplo no se aplican a una base alojada que no sea de pruebas (nombre terminado en _test). ' +
        'Para el despliegue use la carga de demostración.'
    );
  }

  const files = selectSeeds(
    (await readdir(seedsDir)).filter((file) => file.endsWith('.sql')).sort(),
    argumentos.hasta
  );
  if (files.length === 0) {
    console.log('No hay scripts de seeds en database/seeds/.');
    return;
  }

  const connection = await connect(process.env, { multipleStatements: true });
  try {
    for (const file of files) {
      const sql = await readFile(path.join(seedsDir, file), 'utf8');
      await connection.query(sql);
      console.log(`Seed aplicado (idempotente): ${file}`);
    }
    console.log('Seeds aplicados. La base cuenta con datos de ejemplo.');
  } finally {
    await connection.end();
  }
});
