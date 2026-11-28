// Permiso de origen para el cliente web (009-despliegue-cumplimiento, T038;
// FR-011, contrato «CORS»). Usa rutas que responden sin consultar la base.
import request from 'supertest';
import { crearApp } from '../../app.js';

const PERMITIDO = 'https://motorix-web.ejemplo.com';
const SEGUNDO = 'http://localhost:5000';
const AJENO = 'https://otro-sitio.ejemplo.com';
const original = process.env.CORS_ORIGIN;

/** Crea la aplicación con el valor indicado de CORS_ORIGIN. */
function appCon(valor) {
  if (valor === undefined) delete process.env.CORS_ORIGIN;
  else process.env.CORS_ORIGIN = valor;
  return crearApp();
}

const cabecerasCors = (respuesta) =>
  Object.keys(respuesta.headers).filter((nombre) => nombre.startsWith('access-control-'));

afterAll(() => {
  if (original === undefined) delete process.env.CORS_ORIGIN;
  else process.env.CORS_ORIGIN = original;
});

describe('origen permitido', () => {
  const app = () => appCon(`${PERMITIDO}, ${SEGUNDO}/`);

  test('recibe el permiso, Vary y la exposición del nombre de archivo, también en errores', async () => {
    const respuesta = await request(app()).get('/api/users').set('Origin', PERMITIDO);
    expect(respuesta.status).toBe(401);
    expect(respuesta.headers['access-control-allow-origin']).toBe(PERMITIDO);
    expect(respuesta.headers.vary).toContain('Origin');
    expect(respuesta.headers['access-control-expose-headers']).toBe('Content-Disposition');
  });

  test('admite varios orígenes separados por coma, con espacios o barra final', async () => {
    const respuesta = await request(app()).get('/api/users').set('Origin', SEGUNDO);
    expect(respuesta.headers['access-control-allow-origin']).toBe(SEGUNDO);
  });

  test('el preflight responde 204 con métodos, cabeceras y vigencia', async () => {
    const respuesta = await request(app())
      .options('/api/auth/login')
      .set('Origin', PERMITIDO)
      .set('Access-Control-Request-Method', 'POST');
    expect(respuesta.status).toBe(204);
    expect(respuesta.headers['access-control-allow-origin']).toBe(PERMITIDO);
    expect(respuesta.headers['access-control-allow-methods']).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(respuesta.headers['access-control-allow-headers']).toBe('Authorization, Content-Type');
    expect(respuesta.headers['access-control-max-age']).toBe('600');
    expect(respuesta.headers).not.toHaveProperty('access-control-allow-credentials');
  });
});

describe('otro origen o sin configuración', () => {
  test.each([
    ['un origen ajeno', PERMITIDO, AJENO],
    ['sin CORS_ORIGIN', undefined, PERMITIDO],
    ['un comodín en la configuración', '*', AJENO],
    ['un origen que solo contiene al permitido', PERMITIDO, `${PERMITIDO}.atacante.invalid`],
  ])('%s no recibe cabeceras CORS', async (_caso, configurado, origen) => {
    const app = appCon(configurado);
    const normal = await request(app).get('/api/users').set('Origin', origen);
    const previa = await request(app).options('/api/auth/login').set('Origin', origen);
    expect(normal.status).toBe(401);
    expect(previa.status).toBe(204);
    expect(cabecerasCors(normal)).toEqual([]);
    expect(cabecerasCors(previa)).toEqual([]);
  });

  test('una petición sin Origin no cambia', async () => {
    const respuesta = await request(appCon(PERMITIDO)).get('/api/users');
    expect(respuesta.status).toBe(401);
    expect(cabecerasCors(respuesta)).toEqual([]);
  });
});
