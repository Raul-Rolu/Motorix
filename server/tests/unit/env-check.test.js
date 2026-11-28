// Validación del entorno al arrancar (009-despliegue-cumplimiento, T037; FR-016,
// contrato «Arranque»): ningún mensaje muestra el valor de una variable.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTrustProxyHops, validateEnvironment } from '../../utils/env-check.js';

const servidor = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const secretoValido = () => randomBytes(32).toString('hex');
const problemas = (env) => validateEnvironment(env).join(' ');

describe('JWT_SECRET', () => {
  test('acepta un secreto de 32 caracteres o más', () => {
    expect(validateEnvironment({ JWT_SECRET: 'a1'.repeat(16) })).toEqual([]);
    expect(validateEnvironment({ JWT_SECRET: secretoValido() })).toEqual([]);
  });

  test.each([undefined, '', '   '])('rechaza un secreto ausente («%s»)', (valor) => {
    expect(problemas({ JWT_SECRET: valor })).toContain('JWT_SECRET');
  });

  test('rechaza un secreto de menos de 32 caracteres sin mostrarlo', () => {
    const corto = randomBytes(16).toString('hex').slice(0, 31);
    const mensaje = problemas({ JWT_SECRET: corto });
    expect(mensaje).toContain('32');
    expect(mensaje).not.toContain(corto);
  });

  test('rechaza el valor de ejemplo de .env.example sin mostrarlo', () => {
    const ejemplo = readFileSync(path.join(servidor, '.env.example'), 'utf8').match(/^JWT_SECRET=(.+)$/m)[1].trim();
    const mensaje = problemas({ JWT_SECRET: ejemplo });
    expect(mensaje).toContain('ejemplo');
    expect(mensaje).not.toContain(ejemplo);
  });
});

describe('TRUST_PROXY', () => {
  test('es 0 si no se define', () => {
    expect(getTrustProxyHops({})).toBe(0);
    expect(getTrustProxyHops({ TRUST_PROXY: '' })).toBe(0);
  });

  test.each(['0', '1', '3', '5'])('acepta «%s» saltos', (valor) => {
    expect(getTrustProxyHops({ TRUST_PROXY: valor })).toBe(Number(valor));
  });

  test.each(['-1', '6', '1.5', 'true', 'loopback', ' 2x'])('rechaza «%s»', (valor) => {
    expect(() => getTrustProxyHops({ TRUST_PROXY: valor })).toThrow('TRUST_PROXY');
    expect(problemas({ JWT_SECRET: secretoValido(), TRUST_PROXY: valor })).toContain('TRUST_PROXY');
  });
});
