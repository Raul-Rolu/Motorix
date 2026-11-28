// Salud del servicio (009-despliegue-cumplimiento, T040; FR-015, contrato
// «Salud»). Usa un pool simulado: no consulta ninguna base.
import { jest } from '@jest/globals';
import request from 'supertest';
import { crearApp } from '../../app.js';
import { setPool } from '../../config/db.js';

const original = process.env.LOG_CLIENT_IP;

afterEach(() => {
  setPool(null);
  if (original === undefined) delete process.env.LOG_CLIENT_IP;
  else process.env.LOG_CLIENT_IP = original;
  jest.restoreAllMocks();
});

const consultar = () => request(crearApp()).get('/api/health');
const BIEN = { servicio: 'motorix-api', estado: 'ok', baseDatos: 'ok' };
const MAL = { servicio: 'motorix-api', estado: 'degradado', baseDatos: 'error' };

describe('GET /api/health', () => {
  test('responde 200 cuando la base contesta', async () => {
    setPool({ query: async () => [[{ 1: 1 }]] });
    const respuesta = await consultar();
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual(BIEN);
  });

  test('responde 503 cuando la base falla, sin detalles internos', async () => {
    setPool({
      query: async () => {
        throw new Error('connect ECONNREFUSED nodo-interno:4000');
      },
    });
    const respuesta = await consultar();
    expect(respuesta.status).toBe(503);
    expect(respuesta.body).toEqual(MAL);
    expect(JSON.stringify(respuesta.body)).not.toContain('nodo-interno');
  });

  test('responde 503 si la base tarda más de 3 segundos', async () => {
    setPool({ query: () => new Promise(() => {}) });
    const inicio = Date.now();
    const respuesta = await consultar();
    const duracion = Date.now() - inicio;
    expect(respuesta.status).toBe(503);
    expect(respuesta.body).toEqual(MAL);
    expect(duracion).toBeGreaterThanOrEqual(2900);
    expect(duracion).toBeLessThan(5000);
  });

  test('con LOG_CLIENT_IP=true registra la IP y cuántas direcciones llegaron, sin cambiar la respuesta', async () => {
    process.env.LOG_CLIENT_IP = 'true';
    setPool({ query: async () => [[]] });
    const registro = jest.spyOn(console, 'log').mockImplementation(() => {});
    const respuesta = await consultar().set('X-Forwarded-For', '198.51.100.1, 198.51.100.2');
    expect(respuesta.body).toEqual(BIEN);
    const lineas = registro.mock.calls.map((llamada) => llamada.join(' ')).join('\n');
    expect(lineas).toMatch(/IP resuelta: \S*127\.0\.0\.1/);
    expect(lineas).toContain('direcciones en X-Forwarded-For: 2');
  });

  test('sin LOG_CLIENT_IP no registra direcciones', async () => {
    delete process.env.LOG_CLIENT_IP;
    setPool({ query: async () => [[]] });
    const registro = jest.spyOn(console, 'log').mockImplementation(() => {});
    await consultar();
    expect(registro).not.toHaveBeenCalled();
  });
});
