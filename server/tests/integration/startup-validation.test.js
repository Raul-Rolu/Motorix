// Arranque del proceso real del servidor (009-despliegue-cumplimiento, T041;
// FR-016): con un entorno inválido no arranca y explica por qué sin mostrar
// valores. Corre solo contra `motorix_test`.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cerrarBaseDePruebas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const servidor = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const puerto = () => String(4000 + Math.floor(Math.random() * 800));

beforeAll(async () => {
  await prepararBaseDePruebas();
});

afterAll(async () => {
  await cerrarBaseDePruebas();
});

/** Arranca `node server.js` y espera a que termine o a que escriba el diagnóstico. */
function ejecutar(entorno) {
  const proceso = spawn(process.execPath, ['server.js'], {
    cwd: servidor,
    env: { ...process.env, DB_NAME: nombreBasePruebas(), PORT: puerto(), TRUST_PROXY: '', ...entorno },
  });
  let salida = '';
  return new Promise((resolver, rechazar) => {
    const limite = setTimeout(() => {
      proceso.kill();
      rechazar(new Error(`Sin respuesta del servidor: ${salida}`));
    }, 15000);
    const terminar = (codigo) => {
      clearTimeout(limite);
      resolver({ codigo, salida });
    };
    const leer = (trozo) => {
      salida += trozo.toString();
      if (salida.includes('Bitácora:')) {
        proceso.once('exit', () => terminar(null));
        proceso.kill();
      }
    };
    proceso.stdout.on('data', leer);
    proceso.stderr.on('data', leer);
    proceso.once('exit', (codigo) => {
      if (!salida.includes('Bitácora:')) terminar(codigo);
    });
  });
}

describe('validación de arranque', () => {
  test.each([
    ['ausente', ''],
    ['corto', randomBytes(6).toString('hex')],
    ['de ejemplo', 'cambiar_en_local_por_un_valor_largo_y_aleatorio'],
  ])('con JWT_SECRET %s no arranca y no muestra el valor', async (_caso, valor) => {
    const { codigo, salida } = await ejecutar({ JWT_SECRET: valor });
    expect(codigo).not.toBe(0);
    expect(salida).toContain('JWT_SECRET');
    expect(salida).not.toContain('escuchando');
    if (valor) expect(salida).not.toContain(valor);
  });

  test('con TRUST_PROXY inválido no arranca', async () => {
    const { codigo, salida } = await ejecutar({ JWT_SECRET: randomBytes(32).toString('hex'), TRUST_PROXY: 'true' });
    expect(codigo).not.toBe(0);
    expect(salida).toContain('TRUST_PROXY');
  });

  test('con un entorno válido arranca e informa base, TLS y desfase horario', async () => {
    const secreto = randomBytes(32).toString('hex');
    const { salida } = await ejecutar({ JWT_SECRET: secreto });
    expect(salida).toContain('escuchando');
    expect(salida).toMatch(
      new RegExp(`Base de datos: ${nombreBasePruebas()} en \\S+ \\| TLS: (sí|no) \\| Desfase horario: [+-]\\d{2}:\\d{2}`)
    );
    expect(salida).not.toContain(secreto);
  });
});
