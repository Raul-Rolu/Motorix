#!/usr/bin/env node
/**
 * Publica la versión 2 de los términos y del aviso de privacidad
 * (009-despliegue-cumplimiento, T058; FR-027; data-model.md, tabla de estados).
 *
 * Nunca modifica versiones ya publicadas ni inserta aceptaciones: cada cuenta debe
 * aceptar la versión 2 en su siguiente uso.
 *
 * Uso (requiere `npm ci` en server/):
 *   node database/scripts/publish-terms.mjs [--sin-env] --confirmar=<base>
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { construirDetalle, ENTIDAD_DE } from '../../server/utils/audit-detail.js';
import { validarPublicacion } from '../../server/validators/terms-validator.js';
import {
  connect,
  describeTarget,
  isMainModule,
  loadEnvironment,
  parseArgs,
  repoRoot,
  requireDatabaseEnv,
  runCli,
} from './cli.mjs';

const VERSION = 2;
const normalize = (text) => String(text).replace(/\r\n/g, '\n').trim();

/** Textos de la versión 2 desde `database/legal/`, ya validados. */
export async function readLegalTexts() {
  const read = async (name) => normalize(await readFile(path.join(repoRoot, 'database', 'legal', name), 'utf8'));
  const { errores, datos } = validarPublicacion({
    terminos: await read('terminos-v2.txt'),
    avisoPrivacidad: await read('aviso-privacidad-v2.txt'),
  });
  if (errores.length > 0) {
    throw new Error(errores.join(' '));
  }
  return { terms: datos.terminos, privacy: datos.avisoPrivacidad };
}

/**
 * Publica la versión 2 si corresponde.
 * @returns {Promise<'published'|'unchanged'>}
 */
export async function publishTerms(connection, { terms, privacy }) {
  await connection.query('START TRANSACTION');
  try {
    const [rows] = await connection.query(
      'SELECT version, terms_text, privacy_text FROM terms_versions WHERE version >= ? ORDER BY version',
      [VERSION]
    );
    const current = rows.find((row) => row.version === VERSION);
    if (current) {
      if (normalize(current.terms_text) !== terms || normalize(current.privacy_text) !== privacy) {
        throw new Error('Ya existe una versión 2 con otro contenido. No se modificó nada.');
      }
      await connection.query('COMMIT');
      return 'unchanged';
    }
    if (rows.length > 0) {
      throw new Error(`Existe una versión posterior (${rows[0].version}) sin la versión 2. No se modificó nada.`);
    }

    const [admins] = await connection.query("SELECT id FROM users WHERE username = 'admin'");
    const author = admins[0]?.id ?? null;
    const [inserted] = await connection.query(
      'INSERT INTO terms_versions (version, terms_text, privacy_text, published_by) VALUES (?, ?, ?, ?)',
      [VERSION, terms, privacy, author]
    );
    await connection.query(
      'INSERT INTO audit_log (user_id, action, entity_type, entity_id, detail) VALUES (?, ?, ?, ?, ?)',
      [author, 'TERMS_PUBLISHED', ENTIDAD_DE.TERMS_PUBLISHED, inserted.insertId, construirDetalle('TERMS_PUBLISHED', { version: VERSION })]
    );
    await connection.query('COMMIT');
    return 'published';
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  }
}

if (isMainModule(import.meta.url)) {
  runCli('Error al publicar los términos', async () => {
    const argumentos = parseArgs(process.argv.slice(2), { flags: ['sin-env'], values: ['confirmar'] });
    await loadEnvironment(argumentos['sin-env']);
    requireDatabaseEnv();
    console.log(describeTarget());
    if (argumentos.confirmar !== process.env.DB_NAME) {
      throw new Error('Para publicar confirme la base de destino con --confirmar=<nombre de la base>. No se modificó nada.');
    }

    const texts = await readLegalTexts();
    const connection = await connect();
    try {
      const result = await publishTerms(connection, texts);
      console.log(
        result === 'published'
          ? 'Versión 2 publicada. Cada cuenta deberá aceptarla.'
          : 'La versión 2 ya está publicada con el mismo texto: no se hizo nada.'
      );
    } finally {
      await connection.end();
    }
  });
}
