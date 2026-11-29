// Guion de comprobaciones de solo lectura contra servidores simulados
// (009-despliegue-cumplimiento, T089; FR-037; contrato `contracts/scripts.md`):
// lista cerrada de peticiones, corte ante un acceso fallido y salida sin secretos.
// No usa la base de datos; las contraseñas se generan al ejecutar.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const guion = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'smoke-readonly.js');
const generar = () => `Aa1${randomBytes(12).toString('base64url')}`;
const ROLES = { admin: 'ADMIN', recepcion: 'RECEPTIONIST', mecanico: 'MECHANIC' };
const CLAVES = {
  DEMO_ADMIN_PASSWORD: generar(),
  DEMO_RECEPCION_PASSWORD: generar(),
  DEMO_MECANICO_PASSWORD: generar(),
};
const TOKEN = (usuario) => `token-secreto-${usuario}-${randomBytes(8).toString('hex')}`;

let api;
let web;
let peticiones;
let fallos;
const tokens = {};

const escuchar = (manejador) =>
  new Promise((resolve) => {
    const servidor = createServer(manejador);
    servidor.listen(0, '127.0.0.1', () => resolve({ servidor, url: `http://127.0.0.1:${servidor.address().port}` }));
  });
const leerCuerpo = (req) =>
  new Promise((resolve) => {
    let texto = '';
    req.on('data', (parte) => (texto += parte));
    req.on('end', () => resolve(texto));
  });
const json = (res, estado, cuerpo, cabeceras = {}) => {
  res.writeHead(estado, { 'Content-Type': 'application/json', ...cabeceras });
  res.end(JSON.stringify(cuerpo));
};

beforeAll(async () => {
  api = await escuchar(async (req, res) => {
    const cuerpo = await leerCuerpo(req);
    peticiones.push(`api ${req.method} ${req.url}`);
    if (req.url === '/api/health') {
      return json(res, fallos.salud ? 503 : 200, { estado: 'ok', baseDatos: fallos.salud ? 'error' : 'ok' });
    }
    if (req.method === 'OPTIONS') {
      const permitido = req.headers.origin === web.url || fallos.corsAbierto;
      res.writeHead(204, permitido
        ? {
            'Access-Control-Allow-Origin': req.headers.origin,
            'Access-Control-Expose-Headers': fallos.sinExposicion ? 'X-Otra' : 'Content-Disposition',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
          }
        : {});
      return res.end();
    }
    if (req.url === '/api/users') return json(res, 401, { error: { codigo: 'NO_AUTENTICADO' } });
    if (req.url === '/api/auth/login') {
      const { identificacion, contrasena } = JSON.parse(cuerpo);
      const variable = `DEMO_${identificacion.toUpperCase()}_PASSWORD`;
      if (fallos.acceso === identificacion || contrasena !== CLAVES[variable]) {
        return json(res, 401, { error: { codigo: 'CREDENCIALES_INVALIDAS' } });
      }
      tokens[identificacion] = TOKEN(identificacion);
      return json(res, 200, { token: tokens[identificacion], usuario: { role: fallos.rol ?? ROLES[identificacion] } });
    }
    if (req.url === '/api/terms/current') {
      const usuario = Object.keys(tokens).find((u) => req.headers.authorization === `Bearer ${tokens[u]}`);
      return json(res, 200, { vigente: { version: fallos.version ?? 2 }, aceptada: (fallos.aceptadas ?? []).includes(usuario) });
    }
    return json(res, 404, {});
  });
  web = await escuchar((req, res) => {
    peticiones.push(`web ${req.method} ${req.url}`);
    const paginas = {
      '/': '<html></html>',
      '/main.dart.js': `var api="${fallos.bundle ?? `${api.url}/api`}";`,
      '/aviso-privacidad.html': `<p>Motorix · Versión ${fallos.pagina ?? 2}</p>`,
    };
    res.writeHead(paginas[req.url] ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(paginas[req.url] ?? '');
  });
});

beforeEach(() => {
  peticiones = [];
  fallos = {};
});

afterAll(() => {
  api.servidor.close();
  web.servidor.close();
});

function correr(argumentos, env = CLAVES) {
  return new Promise((resolve) => {
    const base = Object.fromEntries(Object.entries(process.env).filter(([clave]) => !clave.startsWith('DEMO_')));
    const proceso = spawn(process.execPath, [guion, ...argumentos], { env: { ...base, ...env } });
    let salida = '';
    proceso.stdout.on('data', (parte) => (salida += parte));
    proceso.stderr.on('data', (parte) => (salida += parte));
    proceso.on('close', (codigo) => resolve({ codigo, salida }));
  });
}
const argumentos = (extra = []) => [`--api=${api.url}/api`, `--web=${web.url}`, ...extra];
const sinSecretos = (salida) => {
  for (const secreto of [...Object.values(CLAVES), ...Object.values(tokens)]) {
    expect({ muestraUnSecreto: salida.includes(secreto) }).toEqual({ muestraUnSecreto: false });
  }
};

const LISTA = [
  'api GET /api/health',
  'web GET /',
  'web GET /main.dart.js',
  'web GET /aviso-privacidad.html',
  'api OPTIONS /api/auth/login',
  'api OPTIONS /api/auth/login',
  'api GET /api/users',
  'api POST /api/auth/login',
  'api POST /api/auth/login',
  'api POST /api/auth/login',
  'api GET /api/terms/current',
  'api GET /api/terms/current',
  'api GET /api/terms/current',
];

describe('lista cerrada de peticiones', () => {
  test('con todo correcto emite solo las previstas, en orden, y termina con código 0', async () => {
    const { codigo, salida } = await correr(argumentos());

    expect(`${codigo} ${salida}`).toContain('8 de 8 comprobaciones correctas');
    expect(codigo).toBe(0);
    expect(peticiones).toEqual(LISTA);
    sinSecretos(salida);
  });

  test('admite direcciones con barra final', async () => {
    const { codigo } = await correr([`--api=${api.url}/api/`, `--web=${web.url}/`]);

    expect(codigo).toBe(0);
    expect(peticiones).toEqual(LISTA);
  });
});

describe('acceso fallido', () => {
  test.each([
    ['admin', 1],
    ['recepcion', 2],
    ['mecanico', 3],
  ])('si falla %s se detiene sin reintentar ni pedir nada más', async (usuario, intentos) => {
    fallos.acceso = usuario;
    const { codigo, salida } = await correr(argumentos());

    expect(codigo).not.toBe(0);
    expect(salida).toContain(usuario);
    expect(peticiones).toEqual(LISTA.slice(0, 7 + intentos));
    sinSecretos(salida);
  });

  test('un rol inesperado también detiene el guion', async () => {
    fallos.rol = 'ADMIN';
    const { codigo } = await correr(argumentos());

    expect(codigo).not.toBe(0);
    expect(peticiones).toEqual(LISTA.slice(0, 9));
  });
});

describe('términos', () => {
  test('--terminos-aceptados indica las cuentas que ya los aceptaron', async () => {
    fallos.aceptadas = ['admin'];

    expect((await correr(argumentos())).codigo).not.toBe(0);
    peticiones = [];
    expect((await correr(argumentos(['--terminos-aceptados=admin']))).codigo).toBe(0);
    expect(peticiones).toEqual(LISTA);
  });

  test('exige la versión 2', async () => {
    fallos.version = 1;

    expect((await correr(argumentos())).codigo).not.toBe(0);
  });
});

describe('cada comprobación puede fallar', () => {
  test.each([
    ['la salud es 503', { salud: true }, 1],
    ['la aplicación apunta a otra API', { bundle: 'http://localhost:3000/api' }, 2],
    ['el aviso no es la versión 2', { pagina: 1 }, 3],
    ['falta exponer el nombre del archivo', { sinExposicion: true }, 4],
    ['un origen ajeno recibe permiso', { corsAbierto: true }, 5],
  ])('si %s', async (_caso, fallo, numero) => {
    Object.assign(fallos, fallo);
    const { codigo, salida } = await correr(argumentos());

    expect(codigo).not.toBe(0);
    expect(salida).toMatch(new RegExp(`FALLA\\s+${numero}\\.`));
    sinSecretos(salida);
  });
});

describe('no hace ninguna petición si faltan datos', () => {
  test.each([
    ['sin --api', () => [`--web=${web.url}`], CLAVES],
    ['sin --web', () => [`--api=${api.url}/api`], CLAVES],
    ['con una cuenta desconocida', () => argumentos(['--terminos-aceptados=root']), CLAVES],
    ['con un argumento desconocido', () => argumentos(['--reintentar']), CLAVES],
    ['sin una contraseña', () => argumentos(), { ...CLAVES, DEMO_MECANICO_PASSWORD: '' }],
  ])('%s', async (_caso, crear, env) => {
    const { codigo, salida } = await correr(crear(), env);

    expect(codigo).not.toBe(0);
    expect(peticiones).toEqual([]);
    sinSecretos(salida);
  });
});
