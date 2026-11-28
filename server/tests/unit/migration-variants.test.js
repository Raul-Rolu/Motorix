// Variantes TiDB de las migraciones 016, 017 y 020 (009-despliegue-cumplimiento,
// T013; FR-007): una operación por sentencia y las mismas definiciones.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const migraciones = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'database', 'migrations');
const VARIANTES = [
  '016_add_part_prices.sql',
  '017_part_purchase_price_stale.sql',
  '020_create_service_types.sql',
];

const sentenciasDe = (ruta) =>
  readFileSync(ruta, 'utf8')
    .split(/\r?\n/)
    .filter((linea) => !linea.trim().startsWith('--'))
    .join(' ')
    .split(';')
    .map((sentencia) => sentencia.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

/** Separa por las comas que no están dentro de paréntesis. */
function operacionesDe(texto) {
  const partes = [];
  let nivel = 0;
  let actual = '';
  for (const caracter of texto) {
    if (caracter === '(') nivel += 1;
    if (caracter === ')') nivel -= 1;
    if (caracter === ',' && nivel === 0) {
      partes.push(actual.trim());
      actual = '';
    } else {
      actual += caracter;
    }
  }
  partes.push(actual.trim());
  return partes;
}

/** Cada cambio como «TABLA: operación», para comparar originales y variantes. */
function cambiosDe(sentencias) {
  return sentencias.flatMap((sentencia) => {
    const alteracion = sentencia.match(/^ALTER TABLE (\w+) (.*)$/i);
    if (!alteracion) return [sentencia];
    return operacionesDe(alteracion[2]).map((operacion) => `${alteracion[1]}: ${operacion}`);
  });
}

describe('variantes TiDB', () => {
  test('existen solo las variantes 016, 017 y 020', () => {
    expect(readdirSync(path.join(migraciones, 'tidb')).sort()).toEqual(VARIANTES);
  });

  describe.each(VARIANTES)('%s', (nombre) => {
    const originales = () => sentenciasDe(path.join(migraciones, nombre));
    const variante = () => sentenciasDe(path.join(migraciones, 'tidb', nombre));

    test('cada ALTER TABLE hace una sola operación', () => {
      for (const sentencia of variante()) {
        const alteracion = sentencia.match(/^ALTER TABLE \w+ (.*)$/i);
        if (alteracion) {
          expect(operacionesDe(alteracion[1])).toHaveLength(1);
        }
      }
    });

    test('conserva los mismos cambios, nombres y definiciones que el original', () => {
      expect(cambiosDe(variante()).sort()).toEqual(cambiosDe(originales()).sort());
    });
  });

  test('en la 020 el índice se crea antes que la llave foránea', () => {
    const sentencias = sentenciasDe(path.join(migraciones, 'tidb', '020_create_service_types.sql'));
    const posicion = (patron) => sentencias.findIndex((s) => patron.test(s));
    const columna = posicion(/ADD COLUMN service_type_id/i);
    const indice = posicion(/CREATE INDEX idx_order_services_type/i);
    const llave = posicion(/ADD CONSTRAINT fk_order_services_type/i);
    expect(columna).toBeGreaterThanOrEqual(0);
    expect(indice).toBeGreaterThan(columna);
    expect(llave).toBeGreaterThan(indice);
  });
});
