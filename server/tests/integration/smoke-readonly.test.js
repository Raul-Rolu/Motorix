// Comprobaciones de solo lectura contra la API real sobre `motorix_test`
// (009-despliegue-cumplimiento, T088; FR-037, SC-005). ATENCIÓN: como todas las
// suites de integración, VACÍA las tablas de la base de pruebas antes y después.
//
// La base se llena con la carga de demostración y las contraseñas se generan al
// ejecutar. Que no cambian datos se demuestra con las filas y las huellas de todas
// las tablas (`check-schema --conteos --huellas`), antes y después.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { crearApp } from '../../app.js';
import { getPool } from '../../config/db.js';
import {
  cerrarBaseDePruebas,
  limpiarTablas,
  nombreBasePruebas,
  prepararBaseDePruebas,
} from '../helpers/db-test.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const carpeta = mkdtempSync(path.join(tmpdir(), 'motorix-lectura-'));
const generar = () => `Aa1${randomBytes(12).toString('base64url')}`;
const CLAVES = {
  DEMO_ADMIN_PASSWORD: generar(),
  DEMO_RECEPCION_PASSWORD: generar(),
  DEMO_MECANICO_PASSWORD: generar(),
};
const ESPERA = 180000;
const entorno = (cambios = {}) => ({ ...process.env, ...CLAVES, DB_NAME: nombreBasePruebas(), ...cambios });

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

let app;
let api;
let web;
let peticiones = [];
let origenPrevio;

const escuchar = (manejador) =>
  new Promise((resolve) => {
    const servidor = createServer(manejador);
    servidor.listen(0, '127.0.0.1', () => resolve({ servidor, url: `http://127.0.0.1:${servidor.address().port}` }));
  });

/** Ejecuta el guion sin bloquear: los servidores de esta prueba deben responderle. */
const comprobar = (extra = [], env = entorno()) =>
  new Promise((resolve) => {
    const proceso = spawn(
      process.execPath,
      [path.join(raiz, 'server', 'scripts', 'smoke-readonly.js'), `--api=${api.url}/api`, `--web=${web.url}`, ...extra],
      { cwd: raiz, env }
    );
    let salida = '';
    proceso.stdout.on('data', (parte) => (salida += parte));
    proceso.stderr.on('data', (parte) => (salida += parte));
    proceso.on('close', (codigo) => resolve({ codigo, salida }));
  });

/** Filas y huella por tabla. */
function fotografia(nombre) {
  const archivo = path.join(carpeta, `${nombre}.json`);
  const corrida = spawnSync(
    process.execPath,
    [path.join(raiz, 'database', 'scripts', 'check-schema.mjs'), '--sin-env', '--conteos', '--huellas', `--salida=${archivo}`],
    { cwd: raiz, env: entorno(), encoding: 'utf8', timeout: ESPERA }
  );
  expect(`${corrida.status} ${corrida.stderr}`).toBe('0 ');
  const { conteos, huellas } = JSON.parse(readFileSync(archivo, 'utf8'));
  expect(Object.keys(huellas).length).toBeGreaterThan(20);
  return { conteos, huellas };
}

const sinSecretos = (salida) => {
  for (const clave of Object.values(CLAVES)) {
    expect({ muestraUnaContrasena: salida.includes(clave) }).toEqual({ muestraUnaContrasena: false });
  }
  expect(salida).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\./);
};
const fallidos = async () =>
  Number((await getPool().query("SELECT COUNT(*) AS total FROM audit_log WHERE action = 'LOGIN_FAILED'"))[0][0].total);

beforeAll(async () => {
  process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
  await prepararBaseDePruebas();
  await limpiarTablas();
  const carga = spawnSync(
    process.execPath,
    [path.join(raiz, 'database', 'demo', 'seed-demo.mjs'), `--confirmar=${nombreBasePruebas()}`],
    { cwd: raiz, env: entorno(), encoding: 'utf8', timeout: ESPERA }
  );
  expect(`${carga.status} ${carga.stderr}`).toBe('0 ');

  web = await escuchar((req, res) => {
    peticiones.push(`web ${req.method} ${req.url}`);
    const paginas = {
      '/': '<html></html>',
      '/main.dart.js': `var api="${api.url}/api";`,
      '/aviso-privacidad.html': readFileSync(path.join(raiz, 'client', 'web', 'aviso-privacidad.html'), 'utf8'),
    };
    res.writeHead(paginas[req.url] ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(paginas[req.url] ?? '');
  });
  origenPrevio = process.env.CORS_ORIGIN;
  process.env.CORS_ORIGIN = web.url;
  app = crearApp();
  api = await escuchar((req, res) => {
    peticiones.push(`api ${req.method} ${req.url}`);
    app(req, res);
  });
}, ESPERA + 60000);

beforeEach(() => {
  peticiones = [];
});

afterAll(async () => {
  if (origenPrevio === undefined) delete process.env.CORS_ORIGIN;
  else process.env.CORS_ORIGIN = origenPrevio;
  api?.servidor.close();
  web?.servidor.close();
  rmSync(carpeta, { recursive: true, force: true });
  await limpiarTablas();
  await cerrarBaseDePruebas();
}, ESPERA);

describe('con todo correcto', () => {
  test('pasan las 8 comprobaciones, solo con las peticiones previstas y sin cambiar ningún dato', async () => {
    const antes = fotografia('antes');

    const { codigo, salida } = await comprobar();

    expect(salida).toContain('8 de 8 comprobaciones correctas');
    expect(codigo).toBe(0);
    expect(peticiones).toEqual(LISTA);
    expect(peticiones.join('\n')).not.toMatch(/dashboard|payments|tickets|terms\/accept/);
    sinSecretos(salida);
    expect(fotografia('despues')).toEqual(antes);
  }, ESPERA);

  test('respeta --terminos-aceptados y tampoco cambia datos', async () => {
    const acceso = await request(app)
      .post('/api/auth/login')
      .send({ identificacion: 'admin', contrasena: CLAVES.DEMO_ADMIN_PASSWORD });
    const cabecera = { Authorization: `Bearer ${acceso.body.token}` };
    const vigente = await request(app).get('/api/terms/current').set(cabecera);
    await request(app).post('/api/terms/accept').set(cabecera).send({ termsVersionId: vigente.body.vigente.id });
    const antes = fotografia('antes-aceptados');

    expect((await comprobar()).codigo).not.toBe(0);
    expect((await comprobar(['--terminos-aceptados=admin'])).codigo).toBe(0);
    expect(fotografia('despues-aceptados')).toEqual(antes);
  }, ESPERA);
});

describe('acceso fallido', () => {
  test('se detiene en el primer fallo, que es lo único que queda registrado', async () => {
    const previos = await fallidos();

    const { codigo, salida } = await comprobar([], entorno({ DEMO_ADMIN_PASSWORD: generar() }));

    expect(codigo).not.toBe(0);
    expect(salida).toContain('cuenta admin');
    expect(peticiones.filter((p) => p === 'api POST /api/auth/login')).toHaveLength(1);
    expect(peticiones.some((p) => p.includes('terms/current'))).toBe(false);
    expect(await fallidos()).toBe(previos + 1);
    sinSecretos(salida);
  }, ESPERA);
});
