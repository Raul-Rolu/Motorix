// Protección de la ayuda de pruebas (009-despliegue-cumplimiento, T026): ninguna
// operación se ejecuta sobre una base cuyo nombre no termine en `_test`.
import { jest } from '@jest/globals';
import { setPool } from '../../config/db.js';
import { limpiarTablas, nombreBasePruebas, prepararBaseDePruebas } from '../helpers/db-test.js';

const original = { nombre: process.env.DB_TEST_NAME, servidor: process.env.DB_HOST };

afterEach(() => {
  for (const [clave, valor] of [
    ['DB_TEST_NAME', original.nombre],
    ['DB_HOST', original.servidor],
  ]) {
    if (valor === undefined) delete process.env[clave];
    else process.env[clave] = valor;
  }
  setPool(null);
});

describe('guardián de la base de pruebas', () => {
  test('usa motorix_test por omisión', () => {
    delete process.env.DB_TEST_NAME;
    expect(nombreBasePruebas()).toBe('motorix_test');
  });

  test.each(['motorix', 'motorix_test_copia', ''])('rechaza la base «%s»', (nombre) => {
    process.env.DB_TEST_NAME = nombre;
    expect(() => nombreBasePruebas()).toThrow('_test');
  });

  test('prepararBaseDePruebas se detiene antes de conectarse', async () => {
    process.env.DB_TEST_NAME = 'motorix';
    process.env.DB_HOST = 'servidor.motorix.invalid';
    await expect(prepararBaseDePruebas()).rejects.toThrow('_test');
  });

  test('limpiarTablas no borra nada si la conexión apunta a otra base', async () => {
    const query = jest.fn(async () => [[{ base: 'motorix' }]]);
    setPool({ query });
    await expect(limpiarTablas()).rejects.toThrow('_test');
    expect(query.mock.calls.map(([sql]) => sql).join(' ')).not.toMatch(/DELETE|SET /i);
  });
});
