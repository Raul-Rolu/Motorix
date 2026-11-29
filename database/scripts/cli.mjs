/**
 * Piezas comunes de los scripts de base de datos (009-despliegue-cumplimiento,
 * T022; FR-009, research R-03, contrato `contracts/scripts.md`).
 *
 * Las dependencias se toman por ruta desde `server/node_modules`, de modo que en un
 * clon limpio basta con `npm ci` dentro de `server/`. Ningún mensaje muestra la
 * contraseña, el usuario ni el nombre completo de un servidor remoto.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getConnectionOptions, getTimeZoneOffset } from '../../server/config/db-options.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Raíz del repositorio. */
export const repoRoot = path.resolve(__dirname, '..', '..');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Importa un archivo de `server/node_modules` y devuelve su exportación por omisión. */
export async function loadDependency(relativePath) {
  const target = path.join(repoRoot, 'server', 'node_modules', ...relativePath.split('/'));
  try {
    return (await import(pathToFileURL(target).href)).default;
  } catch (error) {
    if (error?.code === 'ERR_MODULE_NOT_FOUND') {
      throw new Error('Faltan las dependencias: ejecute `npm ci` dentro de la carpeta server/.');
    }
    throw error;
  }
}

/**
 * Interpreta `--bandera` y `--clave=valor`. Cualquier argumento desconocido o mal
 * formado detiene el script (así un error de tecleo no cambia lo que se hace).
 */
export function parseArgs(argv, { flags = [], values = [] } = {}) {
  const result = {};
  for (const argument of argv) {
    const match = argument.match(/^--([a-z-]+)(?:=(.*))?$/s);
    const [, name, value] = match ?? [];
    if (match && flags.includes(name) && value === undefined) {
      result[name] = true;
    } else if (match && values.includes(name) && value !== undefined) {
      result[name] = value;
    } else {
      throw new Error(`Argumento no reconocido o incompleto: ${argument}`);
    }
  }
  return result;
}

/** Carga `server/.env` (sin pisar variables ya definidas), salvo que se pida omitirlo. */
export async function loadEnvironment(skip = false) {
  if (skip) return;
  const dotenv = await loadDependency('dotenv/lib/main.js');
  dotenv.config({ path: path.join(repoRoot, 'server', '.env') });
}

export function requireDatabaseEnv(env = process.env) {
  if (!env.DB_USER || !env.DB_NAME) {
    throw new Error(
      'Faltan variables de entorno: DB_USER y DB_NAME son obligatorias. ' +
        'Copia server/.env.example a server/.env y complétalo, o entrégalas con node --env-file.'
    );
  }
}

export const isTestDatabase = (name) => String(name ?? '').endsWith('_test');

/** ¿El módulo se ejecuta directamente (y no se está importando)? */
export function isMainModule(moduleUrl) {
  if (!process.argv[1]) return false;
  const normalize = (file) => (process.platform === 'win32' ? file.toLowerCase() : file);
  return normalize(path.resolve(process.argv[1])) === normalize(fileURLToPath(moduleUrl));
}

/** `local` para el equipo propio; de un servidor remoto solo se muestra el dominio. */
export function maskHost(host) {
  const value = String(host || 'localhost');
  if (LOCAL_HOSTS.has(value)) return 'local';
  const parts = value.split('.');
  if (parts.length < 2 || /^[\d.]+$/.test(value) || value.includes(':')) return '***';
  return `***.${parts.slice(-2).join('.')}`;
}

/** Primera línea de cada script: a qué se va a conectar, sin datos sensibles. */
export function describeTarget(env = process.env) {
  return (
    `Base: ${env.DB_NAME} | Servidor: ${maskHost(env.DB_HOST)} | ` +
    `TLS: ${env.DB_SSL === 'true' ? 'sí' : 'no'} | Desfase horario: ${getTimeZoneOffset()}`
  );
}

/** Quita de un texto la contraseña, el usuario y los datos de un servidor remoto. */
export function maskSecrets(text, env = process.env) {
  const host = env.DB_HOST;
  const remote = host && !LOCAL_HOSTS.has(host);
  const hidden = [env.DB_PASSWORD, env.DB_USER, remote ? host : null].filter((value) => value && value.length > 2);
  let result = hidden.reduce((current, value) => current.split(value).join('***'), String(text));
  if (remote) {
    result = result.replace(/\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}\b/g, '***');
  }
  return result;
}

/** Conexión a la base indicada en el entorno, con la zona horaria del proceso. */
export async function connect(env = process.env, extra = {}) {
  const mysql = await loadDependency('mysql2/promise.js');
  const connection = await mysql.createConnection({ ...getConnectionOptions(env), ...extra });
  await connection.query('SET time_zone = ?', [getTimeZoneOffset()]);
  return connection;
}

/** Seeds hasta el número indicado (`--hasta=NNN`); sin límite, todos. */
export function selectSeeds(files, upTo) {
  if (upTo === undefined) return files;
  if (!/^\d{3}$/.test(upTo)) {
    throw new Error('--hasta debe ser un número de tres dígitos, por ejemplo --hasta=010.');
  }
  return files.filter((file) => file.slice(0, 3) <= upTo);
}

/** Ejecuta el script y muestra cualquier error sin datos sensibles. */
export function runCli(prefix, main) {
  main().catch((error) => {
    const detail = error?.message || error?.code || 'error desconocido';
    console.error(`${prefix}: ${maskSecrets(detail)}`);
    process.exitCode = 1;
  });
}
