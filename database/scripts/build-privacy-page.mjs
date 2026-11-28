#!/usr/bin/env node
/**
 * Genera la página pública del aviso de privacidad (009-despliegue-cumplimiento,
 * T057; FR-029; contrato `contracts/cliente-web.md`).
 *
 * La única fuente del texto es `database/legal/aviso-privacidad-v2.txt`. La página
 * usa los colores, la tipografía y los espaciados del tema de la aplicación
 * (`client/lib/config/theme.dart`), no ejecuta guiones, no carga nada externo y
 * pide no ser indexada.
 *
 * Formato de la fuente: bloques separados por una línea en blanco. El primer bloque
 * es la nota destacada; una línea sola en mayúsculas es un apartado; una línea sola
 * que empieza con número («1. …») y no termina en punto es un subapartado.
 *
 * Uso:
 *   node database/scripts/build-privacy-page.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isMainModule, repoRoot, runCli } from './cli.mjs';

const SOURCE = path.join(repoRoot, 'database', 'legal', 'aviso-privacidad-v2.txt');
const TARGET = path.join(repoRoot, 'client', 'web', 'aviso-privacidad.html');
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

const isSection = (block) => !block.includes('\n') && block === block.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(block);
const isSubsection = (block) => /^\d+\. [^\n]{1,90}$/.test(block) && !block.endsWith('.');

function renderBlock(block, index) {
  const text = escapeHtml(block);
  if (index === 0) return `    <p class="nota">${text}</p>`;
  if (isSection(block)) return `    <h2>${text}</h2>`;
  if (isSubsection(block)) return `    <h3>${text}</h3>`;
  return `    <p>${text}</p>`;
}

const STYLES = `
    :root {
      --acento: #2E7D32;
      --fondo: #F7F8F7;
      --superficie: #FFFFFF;
      --borde: #DADCE0;
      --texto: #1B1B1B;
      --texto-secundario: #5F6368;
      --xs: 4px;
      --s: 8px;
      --m: 16px;
      --l: 24px;
      --xl: 32px;
      --radio: 8px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: var(--m);
      background: var(--fondo);
      color: var(--texto);
      font-family: Roboto, "Segoe UI", Arial, sans-serif;
      font-size: 14px;
      font-weight: 400;
      line-height: 1.6;
    }
    .panel {
      max-width: 720px;
      margin: 0 auto;
      padding: var(--l);
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
    }
    header { margin: 0 0 var(--l); }
    .etiqueta {
      margin: 0 0 var(--xs);
      color: var(--texto-secundario);
      font-size: 12px;
    }
    h1 { margin: 0; color: var(--acento); font-size: 28px; font-weight: 400; line-height: 1.3; }
    h2 { margin: var(--xl) 0 var(--m); font-size: 22px; font-weight: 400; line-height: 1.3; }
    h3 { margin: var(--l) 0 var(--s); font-size: 16px; font-weight: 500; }
    p { margin: 0 0 var(--m); white-space: pre-line; overflow-wrap: anywhere; }
    .nota {
      padding: var(--m);
      border: 1px solid var(--acento);
      border-radius: var(--radio);
      font-weight: 500;
    }
  `;

/** HTML completo de la página a partir del texto del aviso. */
export function renderPrivacyPage(source) {
  const blocks = source
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim());
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Aviso de privacidad — Motorix</title>
  <!-- Generado por database/scripts/build-privacy-page.mjs: no editar a mano. -->
  <style>${STYLES}</style>
</head>
<body>
  <div class="panel">
  <header>
    <p class="etiqueta">Motorix · Versión 2</p>
    <h1>Aviso de privacidad</h1>
  </header>
  <main>
${blocks.map(renderBlock).join('\n')}
  </main>
  </div>
</body>
</html>
`;
}

if (isMainModule(import.meta.url)) {
  runCli('Error al generar la página del aviso', async () => {
    await writeFile(TARGET, renderPrivacyPage(await readFile(SOURCE, 'utf8')), 'utf8');
    console.log('Página generada: client/web/aviso-privacidad.html');
  });
}
