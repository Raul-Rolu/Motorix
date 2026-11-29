// Contraseñas de las cuentas de demostración (009-despliegue-cumplimiento, T077;
// FR-031). Las contraseñas de estas pruebas se generan al ejecutarlas: ninguna
// queda escrita en el repositorio. No usa la base de datos.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import {
  DEMO_ACCOUNTS,
  loadPublishedSources,
  validateDemoPasswords,
} from '../../../database/demo/passwords.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SIN_FUENTES = { hashes: [], texts: [] };
const VARIABLES = ['DEMO_ADMIN_PASSWORD', 'DEMO_RECEPCION_PASSWORD', 'DEMO_MECANICO_PASSWORD'];

/** Contraseña válida y distinta en cada llamada. */
const generar = () => `Aa1${randomBytes(12).toString('base64url')}`;

const entorno = (cambios = {}) => ({
  DEMO_ADMIN_PASSWORD: generar(),
  DEMO_RECEPCION_PASSWORD: generar(),
  DEMO_MECANICO_PASSWORD: generar(),
  ...cambios,
});

/** Mensaje del rechazo; falla si la validación acepta. */
async function rechazo(env, fuentes = SIN_FUENTES) {
  try {
    await validateDemoPasswords(env, fuentes);
  } catch (error) {
    return error.message;
  }
  throw new Error('Se esperaba que las contraseñas fueran rechazadas.');
}

/** Ningún valor entregado puede aparecer en un mensaje. */
const sinValores = (mensaje, env) => {
  for (const valor of Object.values(env).filter(Boolean)) {
    expect({ muestraUnaContrasena: mensaje.includes(valor) }).toEqual({ muestraUnaContrasena: false });
  }
};

describe('cuentas de demostración', () => {
  test('son admin, recepcion y mecanico, cada una con su variable', () => {
    expect(DEMO_ACCOUNTS.map(({ username, variable }) => [username, variable])).toEqual([
      ['admin', VARIABLES[0]],
      ['recepcion', VARIABLES[1]],
      ['mecanico', VARIABLES[2]],
    ]);
  });

  test('acepta tres contraseñas válidas y distintas y las entrega por usuario', async () => {
    const env = entorno();

    await expect(validateDemoPasswords(env, SIN_FUENTES)).resolves.toEqual({
      admin: env.DEMO_ADMIN_PASSWORD,
      recepcion: env.DEMO_RECEPCION_PASSWORD,
      mecanico: env.DEMO_MECANICO_PASSWORD,
    });
  });

  test('acepta el mínimo exacto de 12 caracteres', async () => {
    const env = entorno({ DEMO_ADMIN_PASSWORD: generar().slice(0, 12) });

    await expect(validateDemoPasswords(env, SIN_FUENTES)).resolves.toBeDefined();
  });
});

describe('rechazos', () => {
  test.each(VARIABLES)('si falta %s', async (variable) => {
    for (const valor of [undefined, '']) {
      const env = entorno({ [variable]: valor });
      const mensaje = await rechazo(env);

      expect(mensaje).toContain(variable);
      expect(mensaje).toMatch(/falta/i);
      sinValores(mensaje, env);
    }
  });

  test.each([
    ['tiene menos de 12 caracteres', () => generar().slice(0, 11), /12 caracteres/],
    ['no tiene mayúscula', () => generar().toLowerCase(), /mayúscula/],
    ['no tiene minúscula', () => generar().toUpperCase(), /minúscula/],
    ['no tiene número', () => `Abcdefgh${randomBytes(12).toString('hex').replace(/\d/g, 'k')}`, /número/],
  ])('si una contraseña %s', async (_regla, crear, motivo) => {
    for (const variable of VARIABLES) {
      const env = entorno({ [variable]: crear() });
      const mensaje = await rechazo(env);

      expect(mensaje).toContain(variable);
      expect(mensaje).toMatch(motivo);
      sinValores(mensaje, env);
    }
  });

  test.each([
    [0, 1],
    [0, 2],
    [1, 2],
  ])('si dos cuentas repiten la contraseña (variables %i y %i)', async (primera, segunda) => {
    const repetida = generar();
    const env = entorno({ [VARIABLES[primera]]: repetida, [VARIABLES[segunda]]: repetida });
    const mensaje = await rechazo(env);

    expect(mensaje).toContain(VARIABLES[primera]);
    expect(mensaje).toContain(VARIABLES[segunda]);
    expect(mensaje).toMatch(/distinta/i);
    sinValores(mensaje, env);
  });

  test('si coincide con el hash de una cuenta de ejemplo', async () => {
    const env = entorno();
    const fuentes = { hashes: [await bcrypt.hash(env.DEMO_RECEPCION_PASSWORD, 4)], texts: [] };
    const mensaje = await rechazo(env, fuentes);

    expect(mensaje).toContain('DEMO_RECEPCION_PASSWORD');
    expect(mensaje).toMatch(/publicada/i);
    expect(mensaje).not.toContain('DEMO_ADMIN_PASSWORD');
    sinValores(mensaje, env);
  });

  test('si aparece escrita en la documentación', async () => {
    const env = entorno();
    const fuentes = { hashes: [], texts: [`Acceso: usuario \`mecanico\`, clave \`${env.DEMO_MECANICO_PASSWORD}\`.`] };
    const mensaje = await rechazo(env, fuentes);

    expect(mensaje).toContain('DEMO_MECANICO_PASSWORD');
    expect(mensaje).toMatch(/publicada/i);
    sinValores(mensaje, env);
  });

  test('informa todos los problemas a la vez', async () => {
    const env = entorno({ DEMO_ADMIN_PASSWORD: undefined, DEMO_MECANICO_PASSWORD: 'corta' });
    const mensaje = await rechazo(env);

    expect(mensaje).toContain('DEMO_ADMIN_PASSWORD');
    expect(mensaje).toContain('DEMO_MECANICO_PASSWORD');
    sinValores(mensaje, env);
  });

  test('no escribe nada en la consola', async () => {
    const salidas = [];
    const originales = { log: console.log, warn: console.warn, error: console.error };
    for (const nivel of Object.keys(originales)) console[nivel] = (...partes) => salidas.push(partes.join(' '));
    try {
      await rechazo(entorno({ DEMO_ADMIN_PASSWORD: 'corta' }));
      await validateDemoPasswords(entorno(), SIN_FUENTES);
    } finally {
      Object.assign(console, originales);
    }

    expect(salidas).toEqual([]);
  });
});

describe('fuentes publicadas del repositorio', () => {
  const leer = (...partes) => readFileSync(path.join(raiz, ...partes), 'utf8');

  test('toma los tres hashes de las cuentas iniciales y los tres documentos', async () => {
    const fuentes = await loadPublishedSources();

    const hashes = leer('database', 'seeds', '001_initial_accounts.sql').match(/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g);
    expect(hashes).toHaveLength(3);
    expect(fuentes.hashes).toEqual(hashes);
    expect(fuentes.texts).toEqual([
      leer('README.md'),
      leer('database', 'README.md'),
      leer('docs', 'project-context.md'),
    ]);
  });

  test('sin fuentes explícitas usa las del repositorio y acepta contraseñas nuevas', async () => {
    await expect(validateDemoPasswords(entorno())).resolves.toBeDefined();
  });

  test('sin fuentes explícitas reconoce una contraseña de ejemplo ya publicada', async () => {
    // Se lee del comentario del seed para no escribirla aquí.
    const [, publicada] = leer('database', 'seeds', '001_initial_accounts.sql').match(/admin\s+->\s+(\S+)/);

    await expect(validateDemoPasswords(entorno({ DEMO_ADMIN_PASSWORD: publicada }))).rejects.toThrow(/publicada/i);
  });
});
