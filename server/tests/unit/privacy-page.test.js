// Página pública del aviso de privacidad (009-despliegue-cumplimiento, T052;
// FR-029): coincide con el texto de la versión 2, usa los valores del tema de la
// aplicación, no carga nada externo y pide no ser indexada.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPrivacyPage } from '../../../database/scripts/build-privacy-page.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const leer = (...partes) => readFileSync(path.join(raiz, ...partes), 'utf8').replace(/\r\n/g, '\n');

const fuente = leer('database', 'legal', 'aviso-privacidad-v2.txt');
const pagina = leer('client', 'web', 'aviso-privacidad.html');
const estilos = pagina.match(/<style>([\s\S]*?)<\/style>/)[1];

const ENTIDADES = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
const sinEntidades = (texto) => texto.replace(/&(lt|gt|quot|#39|amp);/g, (entidad) => ENTIDADES[entidad]);
const compacto = (texto) => texto.replace(/\s+/g, ' ').trim();
const textoDelAviso = (html) =>
  compacto(sinEntidades(html.match(/<main>([\s\S]*?)<\/main>/)[1].replace(/<[^>]+>/g, ' ')));

describe('contenido', () => {
  test('el texto de la página coincide con el aviso de la versión 2', () => {
    const publicada = textoDelAviso(pagina);
    const esperada = compacto(fuente);
    // Si difieren, se muestra dónde empieza la diferencia.
    let posicion = 0;
    while (posicion < esperada.length && publicada[posicion] === esperada[posicion]) posicion += 1;
    const fragmento = (texto) => texto.slice(Math.max(0, posicion - 40), posicion + 60);
    expect(fragmento(publicada)).toBe(fragmento(esperada));
    expect(publicada).toBe(esperada);
  });

  test('la página está generada a partir de la fuente actual', () => {
    expect(pagina).toBe(renderPrivacyPage(fuente));
  });

  test('indica «Versión 2» y muestra la nota de ejemplo antes que el resto', () => {
    expect(pagina).toMatch(/<header>[\s\S]*Versión 2[\s\S]*<\/header>/);
    const cuerpo = pagina.slice(pagina.indexOf('<main>'));
    expect(cuerpo.indexOf('class="nota"')).toBeGreaterThan(0);
    expect(cuerpo.indexOf('class="nota"')).toBeLessThan(cuerpo.indexOf('<h2>'));
    expect(cuerpo).toContain('Documento de ejemplo con datos ficticios, elaborado con fines académicos.');
  });

  test('escapa el texto para que no pueda insertar código', () => {
    const html = renderPrivacyPage('Nota\n\n<script>alert("x")</script> & más');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; más');
  });

  test('no ejecuta guiones ni carga recursos externos', () => {
    expect(pagina).not.toMatch(/<script|<link|<img|<iframe|@import|url\(|\son[a-z]+=|(src|href)=/i);
  });

  test('declara idioma, codificación y ancho de pantalla', () => {
    expect(pagina).toMatch(/<html lang="es">/);
    expect(pagina).toMatch(/<meta charset="utf-8">/);
    expect(pagina).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1">/);
  });
});

describe('indexación', () => {
  test('la página pide no ser indexada', () => {
    expect(pagina).toMatch(/<meta name="robots" content="noindex">/);
  });

  test('robots.txt permite recorrer el aviso para que se pueda leer «noindex»', () => {
    const robots = leer('client', 'web', 'robots.txt');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).not.toMatch(/^\s*Disallow\s*:/im);
  });
});

describe('apariencia: valores del tema de la aplicación', () => {
  const tema = leer('client', 'lib', 'config', 'theme.dart');
  const color = (nombre) => `#${tema.match(new RegExp(`Color ${nombre} = Color\\(0xFF([0-9A-F]{6})\\)`))[1]}`;
  const medida = (nombre) => Number(tema.match(new RegExp(`double ${nombre} = (\\d+);`))[1]);
  const COLORES = ['acento', 'fondo', 'superficie', 'borde', 'textoPrincipal', 'textoSecundario'].map(color);

  test('declara los colores del tema como variables y no usa ningún otro', () => {
    const usados = [...new Set(estilos.match(/#[0-9A-Fa-f]{3,8}\b/g))];
    expect(usados.sort()).toEqual([...new Set(COLORES)].sort());
    expect(estilos.replace(/:root\s*\{[^}]*\}/, '')).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|rgb|hsl/);
    expect(estilos).toContain(`--acento: ${color('acento')};`);
  });

  test('no usa la paleta del documento de diseño', () => {
    expect(pagina).not.toMatch(/#9B4F55|#F5F2F1|#231F20|IBM Plex/i);
  });

  test('los espaciados y el radio son los del tema', () => {
    const espaciados = ['xs', 's', 'm', 'l', 'xl'].map(medida);
    const radio = medida('radio');
    expect([...espaciados, radio]).toEqual([4, 8, 16, 24, 32, 8]);
    for (const nombre of ['xs', 's', 'm', 'l', 'xl']) {
      expect(estilos).toContain(`--${nombre}: ${medida(nombre)}px;`);
    }
    expect(estilos).toContain(`--radio: ${radio}px;`);
    const declaraciones = estilos.match(/(margin|padding|gap|border-radius)[a-z-]*:[^;}]+/g);
    for (const declaracion of declaraciones) {
      const valores = declaracion.split(':')[1].trim().split(/\s+/);
      for (const valor of valores) {
        expect({ declaracion, valido: /^(0|auto|var\(--(xs|s|m|l|xl|radio)\))$/.test(valor) }).toEqual({ declaracion, valido: true });
      }
    }
  });

  test('usa Roboto con respaldo del sistema y la escala de tamaños de la aplicación', () => {
    expect(estilos).toMatch(/font-family: Roboto, [^;]*sans-serif;/);
    const tamanos = [...new Set(estilos.match(/font-size: \d+px/g))].sort();
    expect(tamanos).toEqual(['font-size: 12px', 'font-size: 14px', 'font-size: 16px', 'font-size: 22px', 'font-size: 28px']);
    expect([...new Set(estilos.match(/font-weight: \d+/g))].sort()).toEqual(['font-weight: 400', 'font-weight: 500']);
    expect(estilos).not.toMatch(/shadow|gradient/);
  });
});
