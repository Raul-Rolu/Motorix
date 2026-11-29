// Publicación de la versión 2 de los términos sobre `motorix_test`
// (009-despliegue-cumplimiento, T053; FR-027; data-model.md, tabla de estados).
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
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
const leer = (nombre) =>
  readFileSync(path.join(raiz, 'database', 'legal', nombre), 'utf8').replace(/\r\n/g, '\n').trim();
const CLAVE = `Aa1${randomBytes(9).toString('hex')}`;

beforeAll(async () => {
  process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
  await prepararBaseDePruebas();
});

beforeEach(async () => {
  await limpiarTablas();
});

afterAll(async () => {
  await limpiarTablas();
  await cerrarBaseDePruebas();
});

const publicar = (argumentos = [`--confirmar=${nombreBasePruebas()}`]) =>
  spawnSync(
    process.execPath,
    [path.join(raiz, 'database', 'scripts', 'publish-terms.mjs'), '--sin-env', ...argumentos],
    { cwd: raiz, env: { ...process.env, DB_NAME: nombreBasePruebas() }, encoding: 'utf8', timeout: 60000 }
  );

const consultar = async (sql) => (await getPool().query(sql))[0];
const versiones = () => consultar('SELECT version, terms_text, privacy_text, published_by FROM terms_versions ORDER BY version');
const publicaciones = () => consultar("SELECT user_id, entity_id, detail FROM audit_log WHERE action = 'TERMS_PUBLISHED'");

async function crearAdmin() {
  const [alta] = await getPool().query(
    "INSERT INTO users (username, email, password_hash, full_name, role) VALUES ('admin', 'admin@ejemplo.com', ?, 'Cuenta de Prueba', 'ADMIN')",
    [await bcrypt.hash(CLAVE, 10)]
  );
  return alta.insertId;
}

const insertarVersion = (version, texto = 'Texto anterior de prueba con longitud suficiente.') =>
  getPool().query('INSERT INTO terms_versions (version, terms_text, privacy_text) VALUES (?, ?, ?)', [version, texto, texto]);

describe('publicación', () => {
  test('en una base sin versiones inserta directamente la 2 con los textos del repositorio', async () => {
    const admin = await crearAdmin();
    const resultado = publicar();

    expect(`${resultado.status} ${resultado.stderr}`).toBe('0 ');
    expect(resultado.stdout).toContain('Versión 2 publicada');
    expect(await versiones()).toEqual([
      { version: 2, terms_text: leer('terminos-v2.txt'), privacy_text: leer('aviso-privacidad-v2.txt'), published_by: admin },
    ]);
    const [fila] = await consultar('SELECT id FROM terms_versions');
    expect(await publicaciones()).toEqual([{ user_id: admin, entity_id: fila.id, detail: 'Versión 2' }]);
  });

  test('con la versión 1 publicada agrega la 2 sin modificar la 1 ni sus aceptaciones', async () => {
    const admin = await crearAdmin();
    const [uno] = await insertarVersion(1);
    await getPool().query('INSERT INTO terms_acceptances (user_id, terms_version_id) VALUES (?, ?)', [admin, uno.insertId]);
    const antes = await consultar('SELECT * FROM terms_versions WHERE version = 1');

    expect(publicar().status).toBe(0);

    expect((await versiones()).map((v) => v.version)).toEqual([1, 2]);
    expect(await consultar('SELECT * FROM terms_versions WHERE version = 1')).toEqual(antes);
    expect(await consultar('SELECT user_id, terms_version_id FROM terms_acceptances')).toEqual([
      { user_id: admin, terms_version_id: uno.insertId },
    ]);
  });

  test('sin cuenta admin publica sin autor', async () => {
    expect(publicar().status).toBe(0);
    expect((await versiones())[0].published_by).toBeNull();
  });

  test('repetida con el mismo texto no hace nada', async () => {
    expect(publicar().status).toBe(0);
    const segunda = publicar();

    expect(segunda.status).toBe(0);
    expect(segunda.stdout).toContain('ya está publicada');
    expect(await versiones()).toHaveLength(1);
    expect(await publicaciones()).toHaveLength(1);
  });

  test.each([
    ['existe una versión 2 con otro contenido', [2]],
    ['existe una versión posterior sin la 2', [1, 3]],
  ])('se detiene sin escribir si %s', async (_caso, existentes) => {
    for (const version of existentes) await insertarVersion(version);
    const antes = await versiones();

    const resultado = publicar();

    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('No se modificó nada');
    expect(await versiones()).toEqual(antes);
    expect(await publicaciones()).toEqual([]);
  });

  test.each([
    ['sin --confirmar', []],
    ['con otra base', ['--confirmar=otra_test']],
  ])('%s muestra el destino y no escribe', async (_caso, argumentos) => {
    const resultado = publicar(argumentos);

    expect(resultado.status).not.toBe(0);
    expect(resultado.stdout).toContain(`Base: ${nombreBasePruebas()}`);
    expect(resultado.stderr).toContain('--confirmar');
    expect(await versiones()).toEqual([]);
  });

  test('tras publicar, las cuentas deben aceptar la versión 2 antes de usar el sistema', async () => {
    await crearAdmin();
    const app = crearApp();
    expect(publicar().status).toBe(0);

    const { token } = (await request(app).post('/api/auth/login').send({ identificacion: 'admin', contrasena: CLAVE })).body;
    const bloqueada = await request(app).get('/api/users').set('Authorization', `Bearer ${token}`);
    const vigente = await request(app).get('/api/terms/current').set('Authorization', `Bearer ${token}`);

    expect(bloqueada.status).toBe(403);
    expect(bloqueada.body.error.codigo).toBe('TERMS_NOT_ACCEPTED');
    expect(vigente.body.vigente.version).toBe(2);
    expect(vigente.body.aceptada).toBe(false);
    expect(await consultar('SELECT * FROM terms_acceptances')).toEqual([]);
  });
});
