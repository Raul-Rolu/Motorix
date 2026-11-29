// Opciones de conexión a la base de datos (009-despliegue-cumplimiento, T011;
// FR-004): TLS verificado solo con DB_SSL=true y comportamiento local intacto.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { jest } from '@jest/globals';
import {
  POOL_SETTINGS,
  applySessionTimeZone,
  getConnectionOptions,
  getTimeZoneOffset,
} from '../../config/db-options.js';

const secreto = randomUUID();
const entorno = (extra = {}) => ({
  DB_HOST: 'servidor.invalid',
  DB_USER: 'usuario_ficticio',
  DB_PASSWORD: secreto,
  DB_NAME: 'motorix_test',
  ...extra,
});

describe('opciones de conexión', () => {
  test('con DB_SSL=true exige TLS 1.2 o superior y verifica el certificado', () => {
    expect(getConnectionOptions(entorno({ DB_SSL: 'true' })).ssl).toEqual({
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    });
  });

  test('sin DB_SSL no agrega la clave ssl', () => {
    expect(getConnectionOptions(entorno())).not.toHaveProperty('ssl');
  });

  test.each(['', '1', 'TRUE', 'false', 'si'])('con DB_SSL="%s" no agrega la clave ssl', (valor) => {
    expect(getConnectionOptions(entorno({ DB_SSL: valor }))).not.toHaveProperty('ssl');
  });

  test('usa localhost y el puerto 3306 por omisión', () => {
    const opciones = getConnectionOptions({ DB_USER: 'u', DB_NAME: 'motorix_test' });
    expect(opciones.host).toBe('localhost');
    expect(opciones.port).toBe(3306);
  });

  test('toma servidor, puerto, usuario, contraseña y base del entorno', () => {
    expect(getConnectionOptions(entorno({ DB_PORT: '4000' }))).toEqual({
      host: 'servidor.invalid',
      port: 4000,
      user: 'usuario_ficticio',
      password: secreto,
      database: 'motorix_test',
    });
  });

  test.each(['abc', '0', '70000', '3306.5'])('un puerto inválido ("%s") da un error que no incluye la contraseña', (puerto) => {
    let mensaje = '';
    try {
      getConnectionOptions(entorno({ DB_PORT: puerto }));
    } catch (error) {
      mensaje = error.message;
    }
    expect(mensaje).toContain('DB_PORT');
    expect(mensaje).not.toContain(secreto);
  });
});

// Zona horaria y pool (T032; FR-005, FR-006).
describe('zona horaria', () => {
  const conDesfase = (minutos) => ({ getTimezoneOffset: () => minutos });

  test.each([
    [360, '-06:00'],
    [0, '+00:00'],
    [-330, '+05:30'],
    [210, '-03:30'],
  ])('un desfase de %i minutos se escribe «%s»', (minutos, esperado) => {
    expect(getTimeZoneOffset(conDesfase(minutos))).toBe(esperado);
  });

  test('con TZ=America/Mexico_City el desfase es -06:00 en invierno y en verano', () => {
    const modulo = new URL('../../config/db-options.js', import.meta.url).href;
    const guion = `import { getTimeZoneOffset } from ${JSON.stringify(modulo)};
      console.log([new Date('2026-01-15T12:00:00Z'), new Date('2026-07-15T12:00:00Z')].map((f) => getTimeZoneOffset(f)).join(' '));`;
    const resultado = spawnSync(process.execPath, ['--input-type=module', '-e', guion], {
      env: { ...process.env, TZ: 'America/Mexico_City' },
      encoding: 'utf8',
    });
    expect(resultado.stdout.trim()).toBe('-06:00 -06:00');
  });

  test('cada conexión nueva del pool fija su zona horaria con el desfase del proceso', () => {
    const consultas = [];
    let alConectar;
    applySessionTimeZone({ on: (evento, manejador) => { if (evento === 'connection') alConectar = manejador; } });
    alConectar({ query: (sql, valores) => consultas.push([sql, valores]) });
    expect(consultas).toEqual([['SET time_zone = ?', [getTimeZoneOffset()]]]);
  });

  test('si no se puede fijar la zona, la conexión se descarta', () => {
    const destroy = jest.fn();
    const aviso = jest.spyOn(console, 'error').mockImplementation(() => {});
    let alConectar;
    applySessionTimeZone({ on: (evento, manejador) => { alConectar = manejador; } });
    alConectar({ query: (sql, valores, callback) => callback(Object.assign(new Error('x'), { code: 'ER_UNKNOWN_TIME_ZONE' })), destroy });
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(aviso.mock.calls.join(' ')).toContain('ER_UNKNOWN_TIME_ZONE');
    aviso.mockRestore();
  });
});

describe('pool', () => {
  test('descarta las conexiones inactivas antes de que el proveedor las cierre', () => {
    expect(POOL_SETTINGS).toEqual({ maxIdle: 2, idleTimeout: 240000 });
  });
});
