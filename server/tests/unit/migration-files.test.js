// Lista de migraciones y elección de variantes (009-despliegue-cumplimiento,
// T012; FR-007, FR-008).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isTiDB, listMigrations } from '../../config/migration-files.js';

const VERSION_TIDB = '8.0.11-TiDB-v7.5.2-serverless';
const VERSION_MYSQL = '9.6.0';

let carpeta;

beforeAll(() => {
  carpeta = mkdtempSync(path.join(tmpdir(), 'motorix-migraciones-'));
  mkdirSync(path.join(carpeta, 'tidb'));
  for (const nombre of ['010_c.sql', '001_a.sql', '002_b.sql', 'notas.txt']) {
    writeFileSync(path.join(carpeta, nombre), 'SELECT 1;');
  }
  writeFileSync(path.join(carpeta, 'tidb', '002_b.sql'), 'SELECT 2;');
  writeFileSync(path.join(carpeta, 'tidb', '099_sin_original.sql'), 'SELECT 3;');
});

afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

describe('detección del servidor', () => {
  test('reconoce TiDB por la versión', () => {
    expect(isTiDB(VERSION_TIDB)).toBe(true);
    expect(isTiDB(VERSION_MYSQL)).toBe(false);
    expect(isTiDB(undefined)).toBe(false);
  });
});

describe('lista de migraciones', () => {
  test('en MySQL usa los originales, en orden numérico y sin archivos ajenos', () => {
    const lista = listMigrations({ version: VERSION_MYSQL, directory: carpeta });
    expect(lista.map((m) => m.name)).toEqual(['001_a.sql', '002_b.sql', '010_c.sql']);
    expect(lista.every((m) => m.variant === false)).toBe(true);
    expect(lista[1].path).toBe(path.join(carpeta, '002_b.sql'));
  });

  test('en TiDB usa la variante solo donde existe y conserva el nombre original', () => {
    const lista = listMigrations({ version: VERSION_TIDB, directory: carpeta });
    expect(lista.map((m) => m.name)).toEqual(['001_a.sql', '002_b.sql', '010_c.sql']);
    expect(lista.map((m) => m.variant)).toEqual([false, true, false]);
    expect(lista[1].path).toBe(path.join(carpeta, 'tidb', '002_b.sql'));
  });

  test('la subcarpeta tidb y una variante sin original no cuentan como migración', () => {
    const nombres = listMigrations({ version: VERSION_TIDB, directory: carpeta }).map((m) => m.name);
    expect(nombres).not.toContain('tidb');
    expect(nombres).not.toContain('099_sin_original.sql');
  });

  test('por omisión lista las 23 migraciones del repositorio', () => {
    const lista = listMigrations({ version: VERSION_MYSQL });
    expect(lista).toHaveLength(23);
    expect(lista[0].name).toBe('001_create_users.sql');
    expect(lista[22].name).toBe('023_create_terms.sql');
  });
});
