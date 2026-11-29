#!/usr/bin/env node
/**
 * Comprobaciones de solo lectura contra el sistema publicado
 * (009-despliegue-cumplimiento, T089; FR-037; contrato `contracts/scripts.md`).
 *
 * Emite únicamente las peticiones de la lista cerrada del contrato: no consulta el
 * panel, los pagos ni los tickets, no acepta términos y no escribe datos. Si un
 * acceso falla se detiene de inmediato, sin reintentar, porque cada fallo queda en
 * la bitácora. Nunca muestra contraseñas ni tokens.
 *
 * Uso (contraseñas en DEMO_ADMIN_PASSWORD, DEMO_RECEPCION_PASSWORD y
 * DEMO_MECANICO_PASSWORD; no lee ningún archivo .env por su cuenta):
 *   node [--env-file=<archivo>] server/scripts/smoke-readonly.js --api=<url>/api --web=<url>
 *        [--terminos-aceptados=admin,recepcion]
 */

const ACCOUNTS = Object.freeze([
  { user: 'admin', role: 'ADMIN', variable: 'DEMO_ADMIN_PASSWORD' },
  { user: 'recepcion', role: 'RECEPTIONIST', variable: 'DEMO_RECEPCION_PASSWORD' },
  { user: 'mecanico', role: 'MECHANIC', variable: 'DEMO_MECANICO_PASSWORD' },
]);
const FOREIGN_ORIGIN = 'https://origen-ajeno.example.com';
/** Un servicio gratuito dormido puede tardar alrededor de un minuto en responder. */
const TIMEOUT_MS = 90000;
const TERMS_VERSION = 2;

/** Detiene el guion: no se hace ninguna petición más. */
class StopError extends Error {}

function parseArguments(argv) {
  const values = {};
  for (const argument of argv) {
    const match = argument.match(/^--(api|web|terminos-aceptados)=(.*)$/s);
    if (!match) throw new Error(`Argumento no reconocido o incompleto: ${argument}`);
    values[match[1]] = match[2];
  }
  const url = (name) => {
    const value = (values[name] ?? '').replace(/\/+$/, '');
    if (!/^https?:\/\/[^/\s]+/.test(value)) throw new Error(`Indique la dirección con --${name}=<url>.`);
    return value;
  };
  const accepted = (values['terminos-aceptados'] ?? '').split(',').map((v) => v.trim()).filter(Boolean);
  const unknown = accepted.filter((name) => !ACCOUNTS.some((account) => account.user === name));
  if (unknown.length > 0) {
    throw new Error(`--terminos-aceptados solo admite: ${ACCOUNTS.map((a) => a.user).join(', ')}.`);
  }
  return { api: url('api'), web: url('web'), accepted };
}

function readPasswords(env) {
  const missing = ACCOUNTS.filter((account) => !env[account.variable]).map((account) => account.variable);
  if (missing.length > 0) throw new Error(`Faltan las variables de contraseña: ${missing.join(', ')}.`);
  return Object.fromEntries(ACCOUNTS.map((account) => [account.user, env[account.variable]]));
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  return { status: response.status, headers: response.headers, text, body };
}

/** Falla la comprobación con un motivo que no incluye secretos. */
function expect(condition, reason) {
  if (!condition) throw new Error(reason);
}
const expectStatus = (response, status) => expect(response.status === status, `respondió ${response.status}, se esperaba ${status}`);

async function run({ api, web, accepted }, passwords, log) {
  const origin = new URL(web).origin;
  const tokens = {};
  const preflight = (from) =>
    request(`${api}/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: from,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    });

  const checks = [
    ['Salud de la API y de la base', async () => {
      const response = await request(`${api}/health`);
      expectStatus(response, 200);
      expect(response.body?.baseDatos === 'ok', 'la base de datos no está disponible');
    }],
    ['Aplicación web publicada y apuntando a la API', async () => {
      expectStatus(await request(`${web}/`), 200);
      const bundle = await request(`${web}/main.dart.js`);
      expectStatus(bundle, 200);
      expect(bundle.text.includes(api), 'la aplicación compilada no contiene la dirección de la API');
    }],
    ['Aviso de privacidad público (versión 2)', async () => {
      const response = await request(`${web}/aviso-privacidad.html`);
      expectStatus(response, 200);
      expect(response.text.includes(`Versión ${TERMS_VERSION}`), `la página no indica «Versión ${TERMS_VERSION}»`);
    }],
    ['El cliente web tiene permiso de origen', async () => {
      const response = await preflight(origin);
      expect(response.status === 204 || response.status === 200, `respondió ${response.status}`);
      expect(response.headers.get('access-control-allow-origin') === origin, `no se permite el origen ${origin}`);
      expect((response.headers.get('access-control-allow-methods') ?? '').includes('POST'), 'no se permite POST');
      expect(
        (response.headers.get('access-control-expose-headers') ?? '').includes('Content-Disposition'),
        'no se expone la cabecera Content-Disposition'
      );
    }],
    ['Un origen ajeno no tiene permiso', async () => {
      const response = await preflight(FOREIGN_ORIGIN);
      expect(!response.headers.get('access-control-allow-origin'), 'el origen ajeno recibió permiso');
    }],
    ['Sin sesión no se consultan usuarios', async () => {
      expectStatus(await request(`${api}/users`), 401);
    }],
    ['Acceso de las tres cuentas', async () => {
      for (const { user, role } of ACCOUNTS) {
        // Cualquier fallo de acceso detiene el guion: no se reintenta.
        try {
          const response = await request(`${api}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identificacion: user, contrasena: passwords[user] }),
          });
          expectStatus(response, 200);
          expect(response.body?.usuario?.role === role, `el rol no es ${role}`);
          expect(typeof response.body?.token === 'string', 'no se recibió la sesión');
          tokens[user] = response.body.token;
        } catch (error) {
          throw new StopError(`cuenta ${user}: ${error.message}`);
        }
      }
    }],
    ['Términos vigentes por cuenta', async () => {
      const problems = [];
      for (const { user } of ACCOUNTS) {
        const response = await request(`${api}/terms/current`, { headers: { Authorization: `Bearer ${tokens[user]}` } });
        const expected = accepted.includes(user);
        if (response.status !== 200) problems.push(`${user}: respondió ${response.status}`);
        else if (response.body?.vigente?.version !== TERMS_VERSION) problems.push(`${user}: la versión vigente no es la ${TERMS_VERSION}`);
        else if (response.body.aceptada !== expected) {
          problems.push(`${user}: se esperaba ${expected ? 'aceptada' : 'pendiente'}`);
        }
      }
      expect(problems.length === 0, problems.join('; '));
    }],
  ];

  let passed = 0;
  for (const [index, [name, check]] of checks.entries()) {
    try {
      await check();
      passed += 1;
      log(`OK    ${index + 1}. ${name}`);
    } catch (error) {
      log(`FALLA ${index + 1}. ${name}: ${error.message}`);
      if (error instanceof StopError) {
        log('Se detiene sin reintentar para no registrar más accesos fallidos.');
        break;
      }
    }
  }
  log(`Resultado: ${passed} de ${checks.length} comprobaciones correctas.`);
  return passed === checks.length;
}

try {
  const options = parseArguments(process.argv.slice(2));
  const passwords = readPasswords(process.env);
  console.log(`API: ${options.api} | Web: ${options.web}`);
  if (!(await run(options, passwords, (line) => console.log(line)))) process.exitCode = 1;
} catch (error) {
  console.error(`Error en las comprobaciones de lectura: ${error.message}`);
  process.exitCode = 1;
}
