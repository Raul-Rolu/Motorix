/**
 * Contraseñas de las cuentas de demostración (009-despliegue-cumplimiento, T080;
 * FR-031). Se entregan por variables de entorno y nunca se muestran en pantalla.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadDependency, repoRoot } from '../scripts/cli.mjs';

export const DEMO_ACCOUNTS = Object.freeze([
  Object.freeze({ username: 'admin', variable: 'DEMO_ADMIN_PASSWORD' }),
  Object.freeze({ username: 'recepcion', variable: 'DEMO_RECEPCION_PASSWORD' }),
  Object.freeze({ username: 'mecanico', variable: 'DEMO_MECANICO_PASSWORD' }),
]);

const MIN_LENGTH = 12;

const RULES = Object.freeze([
  [(value) => value.length >= MIN_LENGTH, `debe tener al menos ${MIN_LENGTH} caracteres`],
  [(value) => /[A-Z]/.test(value), 'debe incluir una mayúscula'],
  [(value) => /[a-z]/.test(value), 'debe incluir una minúscula'],
  [(value) => /[0-9]/.test(value), 'debe incluir un número'],
]);

const BCRYPT_HASH = /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g;
const DOCUMENTS = Object.freeze([['README.md'], ['database', 'README.md'], ['docs', 'project-context.md']]);

/** Lo que ya está publicado en el repositorio: hashes de las cuentas de ejemplo y documentos. */
export async function loadPublishedSources() {
  const read = (...parts) => readFile(path.join(repoRoot, ...parts), 'utf8');
  const seed = await read('database', 'seeds', '001_initial_accounts.sql');
  return {
    hashes: seed.match(BCRYPT_HASH) ?? [],
    texts: await Promise.all(DOCUMENTS.map((parts) => read(...parts))),
  };
}

async function isPublished(value, { hashes, texts }, bcrypt) {
  if (texts.some((text) => text.includes(value))) return true;
  for (const hash of hashes) {
    if (await bcrypt.compare(value, hash)) return true;
  }
  return false;
}

/**
 * Valida las tres contraseñas del entorno.
 * @returns {Promise<{admin: string, recepcion: string, mecanico: string}>}
 * @throws {Error} Con todos los problemas; nombra las variables, nunca sus valores.
 */
export async function validateDemoPasswords(env, sources) {
  const published = sources ?? (await loadPublishedSources());
  const bcrypt = await loadDependency('bcrypt/bcrypt.js');
  const problems = [];
  const passwords = {};

  for (const { username, variable } of DEMO_ACCOUNTS) {
    const value = env[variable];
    if (!value) {
      problems.push(`Falta la variable ${variable}.`);
      continue;
    }
    for (const [isValid, requirement] of RULES) {
      if (!isValid(value)) problems.push(`${variable} ${requirement}.`);
    }
    if (await isPublished(value, published, bcrypt)) {
      problems.push(`${variable} usa una contraseña publicada en el repositorio; elija otra.`);
    }
    passwords[username] = value;
  }

  DEMO_ACCOUNTS.forEach((first, index) => {
    for (const second of DEMO_ACCOUNTS.slice(index + 1)) {
      if (env[first.variable] && env[first.variable] === env[second.variable]) {
        problems.push(`${first.variable} y ${second.variable} deben ser distintas.`);
      }
    }
  });

  if (problems.length > 0) {
    throw new Error(problems.join(' '));
  }
  return passwords;
}
