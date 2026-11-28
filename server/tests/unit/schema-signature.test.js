// Firma normalizada del esquema y su comparación (009-despliegue-cumplimiento,
// T015; FR-007; contrato «Comparación de esquemas»).
import { buildSignature, compareSignatures } from '../../../database/scripts/schema-signature.mjs';

/** Filas tal como las entrega information_schema, para una base mínima. */
function filas({ tidb = false } = {}) {
  return {
    tables: [
      { table_name: 'clients', table_collation: 'utf8mb4_unicode_ci' },
      { table_name: 'vehicles', table_collation: 'utf8mb4_unicode_ci' },
    ],
    columns: [
      { table_name: 'clients', column_name: 'id', column_type: tidb ? 'int(10) unsigned' : 'int unsigned', is_nullable: 'NO', column_default: null, extra: 'auto_increment', collation_name: null },
      { table_name: 'vehicles', column_name: 'id', column_type: tidb ? 'int(10) unsigned' : 'int unsigned', is_nullable: 'NO', column_default: null, extra: 'auto_increment', collation_name: null },
      { table_name: 'vehicles', column_name: 'client_id', column_type: tidb ? 'int(10) unsigned' : 'int unsigned', is_nullable: 'NO', column_default: null, extra: '', collation_name: null },
      { table_name: 'vehicles', column_name: 'active', column_type: 'tinyint(1)', is_nullable: 'NO', column_default: tidb ? '1' : "'1'", extra: '', collation_name: null },
      { table_name: 'vehicles', column_name: 'updated_at', column_type: 'datetime', is_nullable: 'NO', column_default: tidb ? 'current_timestamp()' : 'CURRENT_TIMESTAMP', extra: tidb ? 'on update current_timestamp()' : 'DEFAULT_GENERATED on update CURRENT_TIMESTAMP', collation_name: null },
    ],
    indexes: [
      { table_name: 'clients', index_name: 'PRIMARY', non_unique: 0, seq_in_index: 1, column_name: 'id' },
      { table_name: 'vehicles', index_name: 'PRIMARY', non_unique: 0, seq_in_index: 1, column_name: 'id' },
      { table_name: 'vehicles', index_name: tidb ? 'fk_vehicles_client' : 'idx_vehicles_client', non_unique: 1, seq_in_index: 1, column_name: 'client_id' },
    ],
    foreignKeys: [
      { table_name: 'vehicles', constraint_name: 'fk_vehicles_client', column_name: 'client_id', ordinal_position: 1, referenced_table_name: 'clients', referenced_column_name: 'id', delete_rule: tidb ? 'RESTRICT' : 'NO ACTION', update_rule: tidb ? 'RESTRICT' : 'NO ACTION' },
    ],
    checks: [{ table_name: 'vehicles', constraint_name: 'ck_vehicles_year' }],
  };
}

const mysqlFirma = (cambios = (f) => f) => ({
  servidor: { tidb: false, checksEnforced: true },
  esquema: buildSignature(cambios(filas())),
});
const tidbFirma = (cambios = (f) => f, servidor = {}) => ({
  servidor: { tidb: true, checksEnforced: true, ...servidor },
  esquema: buildSignature(cambios(filas({ tidb: true }))),
});

describe('normalización', () => {
  test('MySQL y TiDB con las mismas definiciones no difieren', () => {
    expect(compareSignatures(mysqlFirma(), tidbFirma())).toEqual({ differences: [], accepted: [] });
  });

  test('quita el ancho de presentación y unifica valores por omisión', () => {
    const { columnas } = tidbFirma().esquema.tablas.vehicles;
    expect(columnas.client_id.tipo).toBe('int unsigned');
    expect(columnas.active).toMatchObject({ tipo: 'tinyint', defecto: '1' });
    expect(columnas.updated_at).toMatchObject({ defecto: 'CURRENT_TIMESTAMP', actualizacionAutomatica: true });
  });

  test('conserva los valores de un ENUM tal cual', () => {
    const firma = buildSignature({
      ...filas(),
      columns: [{ table_name: 'clients', column_name: 'tipo', column_type: "ENUM('ADMIN','x')", is_nullable: 'YES', column_default: null, extra: '', collation_name: 'utf8mb4_unicode_ci' }],
    });
    expect(firma.tablas.clients.columnas.tipo.tipo).toBe("enum('ADMIN','x')");
  });
});

describe('diferencias que fallan', () => {
  const fallas = (b) => compareSignatures(mysqlFirma(), b).differences;

  test('una llave foránea ausente', () => {
    expect(fallas(tidbFirma((f) => ({ ...f, foreignKeys: [] }))).join(' ')).toContain('fk_vehicles_client');
  });

  test('una columna con otro tipo', () => {
    const otra = tidbFirma((f) => ({ ...f, columns: f.columns.map((c) => (c.column_name === 'client_id' ? { ...c, column_type: 'bigint unsigned' } : c)) }));
    expect(fallas(otra).join(' ')).toContain('vehicles.client_id');
  });

  test('una columna ausente', () => {
    const otra = tidbFirma((f) => ({ ...f, columns: f.columns.filter((c) => c.column_name !== 'active') }));
    expect(fallas(otra).join(' ')).toContain('vehicles.active');
  });

  test('una collation distinta', () => {
    const otra = tidbFirma((f) => ({ ...f, tables: f.tables.map((t) => ({ ...t, table_collation: 'utf8mb4_bin' })) }));
    expect(fallas(otra).length).toBeGreaterThan(0);
  });

  test('una tabla ausente', () => {
    const otra = tidbFirma((f) => ({ ...f, tables: f.tables.slice(0, 1) }));
    expect(fallas(otra).join(' ')).toContain('vehicles');
  });

  test('un índice que no sostiene ninguna llave foránea', () => {
    const otra = tidbFirma((f) => ({ ...f, indexes: [...f.indexes, { table_name: 'vehicles', index_name: 'idx_extra', non_unique: 1, seq_in_index: 1, column_name: 'active' }] }));
    expect(fallas(otra).join(' ')).toContain('idx_extra');
  });

  test('un índice con el mismo contenido y otro nombre no automático', () => {
    const con = (nombre) => (f) => ({ ...f, indexes: [...f.indexes, { table_name: 'vehicles', index_name: nombre, non_unique: 1, seq_in_index: 1, column_name: 'active' }] });
    expect(compareSignatures(mysqlFirma(con('idx_uno')), tidbFirma(con('idx_dos'))).differences).toHaveLength(1);
  });
});

describe('diferencias aceptadas', () => {
  test('un índice presente en un solo lado para sostener una llave foránea', () => {
    const otra = tidbFirma((f) => ({ ...f, indexes: [...f.indexes, { table_name: 'vehicles', index_name: 'idx_vehicles_client_2', non_unique: 1, seq_in_index: 1, column_name: 'client_id' }] }));
    const resultado = compareSignatures(mysqlFirma(), otra);
    expect(resultado.differences).toEqual([]);
    expect(resultado.accepted).toHaveLength(1);
  });

  test('un CHECK ausente en TiDB cuando no los hace cumplir', () => {
    const resultado = compareSignatures(mysqlFirma(), tidbFirma((f) => ({ ...f, checks: [] }), { checksEnforced: false }));
    expect(resultado.differences).toEqual([]);
    expect(resultado.accepted.join(' ')).toContain('ck_vehicles_year');
  });

  test('un CHECK ausente en TiDB que sí los hace cumplir falla', () => {
    expect(compareSignatures(mysqlFirma(), tidbFirma((f) => ({ ...f, checks: [] }))).differences).toHaveLength(1);
  });

  test('un CHECK ausente en MySQL falla aunque el otro lado no los haga cumplir', () => {
    const resultado = compareSignatures(mysqlFirma((f) => ({ ...f, checks: [] })), tidbFirma((f) => f, { checksEnforced: false }));
    expect(resultado.differences).toHaveLength(1);
  });
});
