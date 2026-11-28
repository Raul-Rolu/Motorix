// Límite de intentos en el inicio de sesión y el cambio de contraseña
// (009-despliegue-cumplimiento, T039; FR-012, FR-013, FR-014, contrato «Límite de
// intentos»). Corre contra `motorix_test`; las contraseñas se generan al ejecutar.
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { crearApp } from '../../app.js';
import { getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const CLAVE = `Aa1${randomBytes(9).toString('hex')}`;
const original = { secreto: process.env.JWT_SECRET, proxy: process.env.TRUST_PROXY };

beforeAll(async () => {
  process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
  await prepararBaseDePruebas();
});

beforeEach(async () => {
  delete process.env.TRUST_PROXY;
  await limpiarTablas();
  await getPool().query(
    "INSERT INTO users (username, email, password_hash, full_name, role) VALUES ('admin', 'admin@ejemplo.com', ?, 'Cuenta de Prueba', 'ADMIN')",
    [await bcrypt.hash(CLAVE, 10)]
  );
});

afterAll(async () => {
  if (original.proxy === undefined) delete process.env.TRUST_PROXY;
  else process.env.TRUST_PROXY = original.proxy;
  await limpiarTablas();
  await cerrarBaseDePruebas();
});

const entrar = (app, contrasena = CLAVE, identificacion = 'admin') =>
  request(app).post('/api/auth/login').send({ identificacion, contrasena });
const fallar = (app) => entrar(app, 'Incorrecta999');

async function fallarVeces(app, veces, peticion = fallar) {
  const estados = [];
  for (let intento = 0; intento < veces; intento += 1) {
    estados.push((await peticion(app)).status);
  }
  return estados;
}

const entradasDeBitacora = async () =>
  Number((await getPool().query("SELECT COUNT(*) AS total FROM audit_log WHERE action = 'LOGIN_FAILED'"))[0][0].total);

describe('límite de intentos', () => {
  test('tras 10 fallos, el intento 11 responde 429 con el mensaje en español', async () => {
    const app = crearApp();
    expect(await fallarVeces(app, 10)).toEqual(Array(10).fill(401));

    const respuesta = await fallar(app);
    expect(respuesta.status).toBe(429);
    expect(respuesta.body).toEqual({
      error: {
        codigo: 'DEMASIADOS_INTENTOS',
        mensaje: 'Demasiados intentos fallidos. Espere 15 minutos y vuelva a intentar.',
      },
    });
  });

  test('bloqueado, responde igual exista o no la cuenta y no escribe en la bitácora', async () => {
    const app = crearApp();
    await fallarVeces(app, 10);
    expect(await entradasDeBitacora()).toBe(10);

    const existente = await entrar(app);
    const inexistente = await entrar(app, 'Incorrecta999', 'nadie');
    expect(existente.status).toBe(429);
    expect(inexistente.status).toBe(429);
    expect(inexistente.body).toEqual(existente.body);
    expect(await entradasDeBitacora()).toBe(10);
  });

  test('los inicios de sesión correctos no cuentan', async () => {
    const app = crearApp();
    for (let vez = 0; vez < 12; vez += 1) {
      expect((await entrar(app)).status).toBe(200);
    }
    expect(await fallarVeces(app, 10)).toEqual(Array(10).fill(401));
    expect((await entrar(app)).status).toBe(429);
  });

  test('el inicio de sesión y el cambio de contraseña comparten el contador', async () => {
    const app = crearApp();
    const { token } = (await entrar(app)).body;
    const cambiar = () =>
      request(app)
        .post('/api/auth/change-password')
        .set('Authorization', `Bearer ${token}`)
        .send({ contrasenaActual: CLAVE, contrasenaNueva: 'corta' });

    await fallarVeces(app, 5);
    expect(await fallarVeces(app, 5, cambiar)).toEqual(Array(5).fill(400));
    expect((await cambiar()).status).toBe(429);
    expect((await entrar(app)).status).toBe(429);
  });

  test('las demás rutas no se ven afectadas', async () => {
    const app = crearApp();
    const { token } = (await entrar(app)).body;
    await fallarVeces(app, 11);
    const respuesta = await request(app).get('/api/terms/current').set('Authorization', `Bearer ${token}`);
    expect(respuesta.status).toBe(200);
  });

  test('detrás de un proxy de confianza, otro origen puede entrar', async () => {
    process.env.TRUST_PROXY = '1';
    const app = crearApp();
    const desde = (ip, contrasena) => entrar(app, contrasena).set('X-Forwarded-For', ip);

    for (let intento = 0; intento < 10; intento += 1) {
      await desde('198.51.100.10', 'Incorrecta999');
    }
    expect((await desde('198.51.100.10', CLAVE)).status).toBe(429);
    expect((await desde('198.51.100.20', CLAVE)).status).toBe(200);
  });

  test('sin proxy de confianza, una cabecera X-Forwarded-For falsa no cambia el origen', async () => {
    const app = crearApp();
    await fallarVeces(app, 10);
    const respuesta = await entrar(app).set('X-Forwarded-For', '203.0.113.99');
    expect(respuesta.status).toBe(429);
  });

  test('las pruebas pueden ajustar el límite solo al crear la aplicación', async () => {
    const app = crearApp({ limiteIntentos: { max: 2 } });
    await fallarVeces(app, 2);
    expect((await fallar(app)).status).toBe(429);
  });
});
