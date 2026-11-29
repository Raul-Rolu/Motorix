// Comportamiento común de los scripts de base de datos
// (009-despliegue-cumplimiento, T014; FR-009): dependencias por ruta, entorno sin
// mezclar, destino enmascarado y protecciones de los seeds. Ninguna prueba se
// conecta a una base real: usan un servidor inexistente o se detienen antes.
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeTarget, maskHost, parseArgs, selectSeeds } from '../../../database/scripts/cli.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const guiones = path.join(raiz, 'database', 'scripts');

function archivosMjs(carpeta) {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(carpeta, entrada.name);
    if (entrada.isDirectory()) return archivosMjs(ruta);
    return entrada.name.endsWith('.mjs') ? [ruta] : [];
  });
}

/** Entorno del proceso sin ninguna variable de base de datos, más las indicadas. */
function entornoLimpio(extra = {}) {
  const base = Object.fromEntries(Object.entries(process.env).filter(([clave]) => !clave.startsWith('DB_')));
  return { ...base, ...extra };
}

const correr = (guion, argumentos, env) =>
  spawnSync(process.execPath, [path.join(guiones, guion), ...argumentos], {
    cwd: raiz,
    env,
    encoding: 'utf8',
    timeout: 15000,
  });

describe('dependencias', () => {
  test('ningún script de database/ importa mysql2, dotenv ni bcrypt por nombre', () => {
    const archivos = archivosMjs(path.join(raiz, 'database'));
    expect(archivos.length).toBeGreaterThan(0);
    for (const archivo of archivos) {
      const codigo = readFileSync(archivo, 'utf8');
      expect({ archivo, porNombre: /(from\s+|import\(\s*)['"](mysql2|dotenv|bcrypt)/.test(codigo) }).toEqual({
        archivo,
        porNombre: false,
      });
    }
  });
});

describe('datos de las sondas', () => {
  test('las sondas de restricciones usan el dominio reservado para ejemplos (RFC 2606)', () => {
    const codigo = readFileSync(path.join(guiones, 'constraint-probes.mjs'), 'utf8');

    expect(codigo).toContain('@example.com');
    expect(codigo).not.toContain('@ejemplo.com');
  });
});

describe('argumentos', () => {
  test('reconoce banderas y valores', () => {
    expect(parseArgs(['--sin-env', '--hasta=010'], { flags: ['sin-env'], values: ['hasta'] })).toEqual({
      'sin-env': true,
      hasta: '010',
    });
  });

  test.each([['--sin-ent'], ['--hasta'], ['--sin-env=1'], ['suelto']])('rechaza el argumento «%s»', (argumento) => {
    expect(() => parseArgs([argumento], { flags: ['sin-env'], values: ['hasta'] })).toThrow(/[Aa]rgumento/);
  });
});

describe('destino', () => {
  test.each(['localhost', '127.0.0.1', '::1'])('«%s» se muestra como local', (servidor) => {
    expect(maskHost(servidor)).toBe('local');
  });

  test('un servidor remoto solo muestra su dominio', () => {
    expect(maskHost('gateway01.us-west-2.prod.aws.ejemplo-nube.com')).toBe('***.ejemplo-nube.com');
    expect(maskHost('203.0.113.7')).toBe('***');
    expect(maskHost('servidor')).toBe('***');
  });

  test('la línea de destino informa base, TLS y desfase sin el servidor completo', () => {
    const linea = describeTarget({ DB_NAME: 'motorix_test', DB_HOST: 'nodo7.ejemplo-nube.com', DB_SSL: 'true' });
    expect(linea).toMatch(/Base: motorix_test \| Servidor: \*\*\*\.ejemplo-nube\.com \| TLS: sí \| Desfase horario: [+-]\d{2}:\d{2}/);
    expect(linea).not.toContain('nodo7');
  });
});

describe('selección de seeds', () => {
  const archivos = ['001_a.sql', '010_b.sql', '011_c.sql', '012_d.sql'];

  test('sin límite los incluye todos', () => {
    expect(selectSeeds(archivos)).toEqual(archivos);
  });

  test('--hasta=011 incluye hasta el 011', () => {
    expect(selectSeeds(archivos, '011')).toEqual(['001_a.sql', '010_b.sql', '011_c.sql']);
  });

  test.each(['11', 'abc', '0011', ''])('rechaza el límite «%s»', (limite) => {
    expect(() => selectSeeds(archivos, limite)).toThrow(/--hasta/);
  });
});

describe('ejecución de los scripts', () => {
  test('con --sin-env no se carga server/.env', () => {
    const resultado = correr('apply-migrations.mjs', ['--sin-env'], entornoLimpio());
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('Faltan variables de entorno');
  });

  test('un fallo de conexión no muestra servidor, usuario ni contraseña', () => {
    const secreto = randomUUID();
    const resultado = correr(
      'apply-migrations.mjs',
      ['--sin-env'],
      entornoLimpio({
        DB_HOST: 'nodo-secreto.motorix.invalid',
        DB_USER: 'prefijo9.usuario_ficticio',
        DB_PASSWORD: secreto,
        DB_NAME: 'motorix_test',
      })
    );
    const salida = `${resultado.stdout}${resultado.stderr}`;
    expect(resultado.status).not.toBe(0);
    expect(salida).toContain('Base: motorix_test');
    expect(salida).toContain('***');
    for (const dato of ['nodo-secreto', 'prefijo9', secreto]) {
      expect(salida).not.toContain(dato);
    }
  });

  test('apply-seeds se niega con DB_SSL=true sobre una base que no es de pruebas', () => {
    const resultado = correr(
      'apply-seeds.mjs',
      ['--sin-env'],
      entornoLimpio({
        DB_HOST: 'servidor.motorix.invalid',
        DB_USER: 'usuario_ficticio',
        DB_PASSWORD: randomUUID(),
        DB_NAME: 'motorix',
        DB_SSL: 'true',
      })
    );
    expect(resultado.status).not.toBe(0);
    expect(resultado.stderr).toContain('_test');
    expect(resultado.stderr).not.toContain('ENOTFOUND');
  });
});
