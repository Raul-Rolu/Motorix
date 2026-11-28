/**
 * Opciones de conexión a la base de datos (009-despliegue-cumplimiento, T016;
 * FR-004, research R-04).
 *
 * Módulo sin dependencias que comparten el servidor, los scripts de `database/` y
 * las pruebas. Toda la configuración viene de variables de entorno. Con
 * `DB_SSL=true` la conexión usa TLS y verifica el certificado del servidor con las
 * autoridades incluidas en Node; sin esa variable no cambia nada.
 *
 * Zona horaria (T034; FR-005, research R-05): cada conexión fija en la base el
 * mismo desfase que tiene el proceso (variable `TZ`), de modo que `NOW()` y
 * `CURDATE()` coinciden con las fechas que calcula Node. Se usa el desfase y no el
 * nombre de la zona para no depender de las tablas de zonas horarias de MySQL.
 */

/**
 * Ajustes del pool (FR-006, research R-06): las conexiones inactivas se descartan
 * antes de que el proveedor de la nube las corte (340 s).
 */
export const POOL_SETTINGS = Object.freeze({ maxIdle: 2, idleTimeout: 240000 });

/** Desfase del proceso respecto a UTC, como `-06:00`. */
export function getTimeZoneOffset(date = new Date()) {
  const minutes = -date.getTimezoneOffset();
  const sign = minutes < 0 ? '-' : '+';
  const absolute = Math.abs(minutes);
  const pad = (value) => String(value).padStart(2, '0');
  return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

/**
 * Hace que cada conexión nueva del pool fije su zona horaria. `mysql2` avisa de la
 * conexión antes de entregarla, así que esta sentencia se ejecuta primero.
 */
export function applySessionTimeZone(pool) {
  pool.on('connection', (connection) => {
    connection.query('SET time_zone = ?', [getTimeZoneOffset()], (error) => {
      if (error) {
        console.error(
          `No se pudo fijar la zona horaria de la conexión (${error.code ?? error.errno}); se descarta.`
        );
        connection.destroy();
      }
    });
  });
  return pool;
}

/** Puerto de la variable `DB_PORT` (3306 por omisión). Lanza si no es válido. */
function leerPuerto(valor) {
  if (valor === undefined || valor === '') {
    return 3306;
  }
  const puerto = Number(valor);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
    throw new Error('DB_PORT debe ser un número entero entre 1 y 65535.');
  }
  return puerto;
}

/**
 * Opciones para `mysql2` a partir del entorno (`DB_HOST`, `DB_PORT`, `DB_USER`,
 * `DB_PASSWORD`, `DB_NAME` y `DB_SSL`).
 */
export function getConnectionOptions(env = process.env) {
  const options = {
    host: env.DB_HOST || 'localhost',
    port: leerPuerto(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  };
  if (env.DB_SSL === 'true') {
    options.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
  }
  return options;
}
