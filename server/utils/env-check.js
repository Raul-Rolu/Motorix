/**
 * Validación del entorno al arrancar (009-despliegue-cumplimiento, T043; FR-016,
 * contrato «Arranque»). Ningún mensaje incluye el valor de una variable.
 */
export const MIN_SECRET_LENGTH = 32;

/** Valor de ejemplo de `.env.example`: nunca sirve como secreto real. */
export const EXAMPLE_SECRET = 'cambiar_en_local_por_un_valor_largo_y_aleatorio';

const MAX_PROXY_HOPS = 5;

/**
 * Número de proxies de confianza delante del servidor (`TRUST_PROXY`, 0 si no se
 * define). Lanza si no es un entero entre 0 y 5.
 */
export function getTrustProxyHops(env = process.env) {
  const value = env.TRUST_PROXY;
  if (value === undefined || value === '') {
    return 0;
  }
  if (!/^\d$/.test(value) || Number(value) > MAX_PROXY_HOPS) {
    throw new Error(`TRUST_PROXY debe ser un número entero entre 0 y ${MAX_PROXY_HOPS}.`);
  }
  return Number(value);
}

/** Problemas que impiden arrancar (lista vacía si el entorno es válido). */
export function validateEnvironment(env = process.env) {
  const problems = [];
  const secret = (env.JWT_SECRET ?? '').trim();

  if (!secret) {
    problems.push('Falta JWT_SECRET: defina un secreto largo y aleatorio.');
  } else if (secret === EXAMPLE_SECRET) {
    problems.push('JWT_SECRET sigue con el valor de ejemplo: genere uno propio.');
  } else if (secret.length < MIN_SECRET_LENGTH) {
    problems.push(`JWT_SECRET debe tener ${MIN_SECRET_LENGTH} caracteres o más.`);
  }

  try {
    getTrustProxyHops(env);
  } catch (error) {
    problems.push(error.message);
  }
  return problems;
}
