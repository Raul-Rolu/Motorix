/**
 * Firma normalizada del esquema y su comparación (009-despliegue-cumplimiento,
 * T025; FR-007, contrato «Comparación de esquemas»).
 *
 * MySQL y TiDB describen lo mismo con formatos distintos en `information_schema`.
 * Aquí se igualan esos formatos y se aceptan SOLO dos diferencias declaradas:
 * CHECK ausentes en TiDB cuando no los hace cumplir, e índices que existen en un
 * lado únicamente para sostener una llave foránea.
 */
const INTEGER_TYPES = /^(tinyint|smallint|mediumint|int|bigint)\(\d+\)/;
const NUMERIC_TYPES = /^(tinyint|smallint|mediumint|int|bigint|decimal|float|double)/;

function normalizeType(value) {
  const text = String(value);
  const open = text.indexOf('(');
  const space = text.indexOf(' ');
  const cut = open === -1 ? text.length : open;
  // Solo se pasa a minúsculas el nombre del tipo: los valores de un ENUM se conservan.
  const head = text.slice(0, space !== -1 && space < cut ? text.length : cut).toLowerCase();
  const tail = text.slice(head.length);
  const rest = /^(enum|set)$/.test(head.trim()) ? tail : tail.toLowerCase();
  return `${head}${rest}`.replace(INTEGER_TYPES, '$1');
}

function normalizeDefault(value, type) {
  if (value === null || value === undefined) return null;
  let text = String(value);
  if (/^current_timestamp(\(\d*\))?$/i.test(text)) return 'CURRENT_TIMESTAMP';
  if (text.length >= 2 && text.startsWith("'") && text.endsWith("'")) text = text.slice(1, -1);
  if (NUMERIC_TYPES.test(type) && text !== '' && !Number.isNaN(Number(text))) return String(Number(text));
  return text;
}

const normalizeRule = (rule) => {
  if (rule === null || rule === undefined) return null;
  return String(rule).toUpperCase() === 'NO ACTION' ? 'RESTRICT' : String(rule).toUpperCase();
};

const byName = (a, b) => a.nombre.localeCompare(b.nombre);

/** Construye la firma a partir de las filas de `information_schema`. */
export function buildSignature({ tables, columns, indexes, foreignKeys, checks }) {
  const tablas = {};
  for (const row of [...tables].sort((a, b) => a.table_name.localeCompare(b.table_name))) {
    tablas[row.table_name] = {
      collation: row.table_collation,
      columnas: {},
      indices: [],
      llavesForaneas: [],
      checks: [],
    };
  }

  for (const row of [...columns].sort((a, b) => a.column_name.localeCompare(b.column_name))) {
    const table = tablas[row.table_name];
    if (!table) continue;
    const tipo = normalizeType(row.column_type);
    const extra = String(row.extra ?? '').toLowerCase();
    table.columnas[row.column_name] = {
      tipo,
      nulable: row.is_nullable === 'YES',
      defecto: normalizeDefault(row.column_default, tipo),
      autoincremento: extra.includes('auto_increment'),
      actualizacionAutomatica: extra.includes('on update current_timestamp'),
      collation: row.collation_name ?? null,
    };
  }

  const group = (rows, orderKey, create, add) => {
    const map = new Map();
    for (const row of [...rows].sort((a, b) => Number(a[orderKey]) - Number(b[orderKey]))) {
      const key = `${row.table_name}.${row.index_name ?? row.constraint_name}`;
      if (!map.has(key)) map.set(key, { table: row.table_name, item: create(row) });
      add(map.get(key).item, row);
    }
    return [...map.values()];
  };

  for (const { table, item } of group(
    indexes,
    'seq_in_index',
    (row) => ({ nombre: row.index_name, unico: Number(row.non_unique) === 0, columnas: [] }),
    (item, row) => item.columnas.push(row.column_name)
  )) {
    tablas[table]?.indices.push(item);
  }

  for (const { table, item } of group(
    foreignKeys,
    'ordinal_position',
    (row) => ({
      nombre: row.constraint_name,
      columnas: [],
      referencia: row.referenced_table_name,
      columnasReferencia: [],
      borrado: normalizeRule(row.delete_rule),
      actualizacion: normalizeRule(row.update_rule),
    }),
    (item, row) => {
      item.columnas.push(row.column_name);
      item.columnasReferencia.push(row.referenced_column_name);
    }
  )) {
    tablas[table]?.llavesForaneas.push(item);
  }

  for (const row of checks) {
    tablas[row.table_name]?.checks.push(row.constraint_name);
  }

  for (const table of Object.values(tablas)) {
    table.indices.sort(byName);
    table.llavesForaneas.sort(byName);
    table.checks.sort();
  }
  return { tablas };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function compareNamed(differences, where, kind, left, right) {
  for (const name of new Set([...Object.keys(left), ...Object.keys(right)])) {
    if (!(name in left) || !(name in right)) {
      differences.push(`${kind} ${where}${name}: solo existe en ${name in left ? 'la primera' : 'la segunda'} base`);
    } else if (!same(left[name], right[name])) {
      differences.push(`${kind} ${where}${name}: ${JSON.stringify(left[name])} frente a ${JSON.stringify(right[name])}`);
    }
  }
}

function compareIndexes(table, left, right, differences, accepted) {
  const keys = [...left.llavesForaneas, ...right.llavesForaneas];
  const foreignNames = new Set(keys.map((key) => key.nombre));
  const supportsForeignKey = (index) => !index.unico && keys.some((key) => same(key.columnas, index.columnas));
  const pending = [...right.indices];
  const unmatched = [];

  for (const index of left.indices) {
    const matches = (other) => other.unico === index.unico && same(other.columnas, index.columnas);
    let position = pending.findIndex((other) => matches(other) && other.nombre === index.nombre);
    if (position === -1) position = pending.findIndex(matches);
    if (position === -1) {
      unmatched.push([index, 'la primera']);
      continue;
    }
    const [other] = pending.splice(position, 1);
    // El nombre solo se ignora en los índices creados automáticamente por una llave.
    if (other.nombre !== index.nombre && !foreignNames.has(index.nombre) && !foreignNames.has(other.nombre)) {
      differences.push(`Índice ${table}: ${index.nombre} frente a ${other.nombre} (${index.columnas.join(', ')})`);
    }
  }

  for (const [index, side] of [...unmatched, ...pending.map((index) => [index, 'la segunda'])]) {
    const text = `Índice ${table}.${index.nombre} (${index.columnas.join(', ')}): solo existe en ${side} base`;
    if (supportsForeignKey(index)) accepted.push(`${text}; sostiene una llave foránea`);
    else differences.push(text);
  }
}

/**
 * Compara dos informes `{ servidor, esquema }`.
 * @returns {{ differences: string[], accepted: string[] }}
 */
export function compareSignatures(first, second) {
  const differences = [];
  const accepted = [];
  const left = first.esquema.tablas;
  const right = second.esquema.tablas;
  const unenforced = (report) => report.servidor?.tidb === true && report.servidor?.checksEnforced === false;

  for (const table of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const a = left[table];
    const b = right[table];
    if (!a || !b) {
      differences.push(`Tabla ${table}: solo existe en ${a ? 'la primera' : 'la segunda'} base`);
      continue;
    }
    if (a.collation !== b.collation) {
      differences.push(`Tabla ${table}: collation ${a.collation} frente a ${b.collation}`);
    }
    compareNamed(differences, `${table}.`, 'Columna', a.columnas, b.columnas);
    const keyed = (list) => Object.fromEntries(list.map((item) => [item.nombre, item]));
    compareNamed(differences, `${table}.`, 'Llave foránea', keyed(a.llavesForaneas), keyed(b.llavesForaneas));
    compareIndexes(table, a, b, differences, accepted);

    for (const check of new Set([...a.checks, ...b.checks])) {
      const inFirst = a.checks.includes(check);
      if (inFirst && b.checks.includes(check)) continue;
      const text = `CHECK ${table}.${check}: solo existe en ${inFirst ? 'la primera' : 'la segunda'} base`;
      if (unenforced(inFirst ? second : first)) accepted.push(`${text}; TiDB no los hace cumplir`);
      else differences.push(text);
    }
  }
  return { differences, accepted };
}
