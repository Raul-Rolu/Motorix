// Textos legales de la versión 2 (009-despliegue-cumplimiento, T051; FR-023 a
// FR-028, FR-039). Comprueba que estén los elementos exigidos y que no se prometa
// lo que el sistema no hace. La fuente legal y los plazos se documentan en
// docs/evidencias/sprint-9-despliegue/afirmaciones-textos.md.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LONGITUD_MAXIMA, LONGITUD_MINIMA, validarPublicacion } from '../../validators/terms-validator.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'database', 'legal');
const leer = (nombre) => readFileSync(path.join(carpeta, nombre), 'utf8').replace(/\r\n/g, '\n').trim();

const terminos = leer('terminos-v2.txt');
const aviso = leer('aviso-privacidad-v2.txt');
const NOTA = 'Documento de ejemplo con datos ficticios, elaborado con fines académicos.';
const RESPONSABLE = [
  'Raul Francisco',
  'Calle Tulum, Col. Centro, Huauchinango, Puebla',
  '0000962416',
  'd2339@huauchinango.tecnm.mx',
];

/** Texto en una sola línea, para buscar frases que cruzan saltos. */
const plano = (texto) => texto.replace(/\s+/g, ' ');
const entre = (texto, desde, hasta) => {
  const inicio = texto.indexOf(desde);
  const fin = hasta ? texto.indexOf(hasta) : texto.length;
  expect({ desde, encontrado: inicio >= 0 && fin > inicio }).toEqual({ desde, encontrado: true });
  return texto.slice(inicio, fin);
};
const simplificado = () => plano(entre(aviso, 'AVISO DE PRIVACIDAD SIMPLIFICADO', 'AVISO DE PRIVACIDAD INTEGRAL'));
const integral = () => entre(aviso, 'AVISO DE PRIVACIDAD INTEGRAL');

describe.each([
  ['términos y condiciones', terminos],
  ['aviso de privacidad', aviso],
])('%s', (_nombre, texto) => {
  test(`cabe en el límite de ${LONGITUD_MINIMA} a ${LONGITUD_MAXIMA} caracteres`, () => {
    expect(texto.length).toBeGreaterThanOrEqual(LONGITUD_MINIMA);
    expect(texto.length).toBeLessThanOrEqual(LONGITUD_MAXIMA);
  });

  test('empieza con la nota de documento de ejemplo', () => {
    expect(texto.split('\n')[0]).toBe(NOTA);
  });

  test('indica la versión 2', () => {
    expect(texto).toContain('Versión 2');
  });

  test.each(RESPONSABLE)('identifica al responsable: «%s»', (dato) => {
    expect(plano(texto)).toContain(dato);
  });

  test('no usa correos ni teléfonos de la plantilla anterior ni se llama plantilla', () => {
    expect(texto).not.toMatch(/PLANTILLA|@motorix\.local|555-000-0000/i);
  });
});

test('ambos textos pasan la validación de publicación del sistema', () => {
  expect(validarPublicacion({ terminos, avisoPrivacidad: aviso }).errores).toEqual([]);
});

describe('aviso integral: elementos del artículo 15', () => {
  test.each([
    ['I. identidad y domicilio', '1. Identidad y domicilio del responsable'],
    ['II. datos tratados', '2. Datos personales que se tratan'],
    ['III. finalidades', '3. Finalidades del tratamiento'],
    ['IV. opciones para limitar', '4. Cómo limitar el uso o la divulgación de sus datos'],
    ['V. derechos ARCO', '5. Derechos de acceso, rectificación, cancelación y oposición (ARCO)'],
    ['VI. cambios al aviso', '10. Cambios a este aviso'],
  ])('tiene el apartado %s', (_elemento, titulo) => {
    expect(integral().split('\n')).toContain(titulo);
  });

  test('señala que no se solicitan datos sensibles ni de tarjeta', () => {
    expect(plano(integral())).toMatch(/no se solicitan datos personales sensibles/i);
    expect(plano(integral())).toMatch(/no se solicitan ni se guardan datos de tarjeta/i);
  });

  test('distingue las finalidades que requieren consentimiento', () => {
    expect(plano(integral())).toMatch(/no requieren (su )?consentimiento/i);
    expect(plano(integral())).toMatch(/requieren (su )?consentimiento.*recordatorios/i);
  });

  test('indica la autoridad', () => {
    expect(plano(integral())).toContain('Secretaría Anticorrupción y Buen Gobierno');
  });

  test('explica la revocación del consentimiento y las vulneraciones de seguridad', () => {
    expect(plano(integral())).toMatch(/revocar su consentimiento/i);
    expect(plano(integral())).toMatch(/vulneraci[oó]n/i);
  });
});

describe('aviso simplificado (artículo 16, fracción II)', () => {
  test.each([
    ['la identidad y domicilio', /Raul Francisco.*Calle Tulum/],
    ['los datos y los sensibles', /no se solicitan datos personales sensibles/i],
    ['las finalidades, distinguiendo el consentimiento', /consentimiento/i],
    ['cómo limitar el uso', /limitar/i],
    ['dónde consultar el integral', /aviso integral.*aviso-privacidad\.html/i],
  ])('incluye %s', (_elemento, patron) => {
    expect(simplificado()).toMatch(patron);
  });
});

describe('procedimiento ARCO', () => {
  test.each([
    ['nombre y domicilio o medio para notificaciones', /nombre.*domicilio.*(otro )?medio para recibir notificaciones/i],
    ['documentos de identidad o representación', /documentos que acrediten (su )?identidad.*representa/i],
    ['descripción de los datos, salvo en acceso', /descripción clara y precisa de los datos.*salvo.*acceso/i],
    ['el derecho que se ejerce', /derecho (ARCO )?que (se )?(pretende )?ejerce/i],
    ['elementos para localizar los datos', /facilite la localización/i],
  ])('la solicitud pide %s (artículo 28)', (_dato, patron) => {
    expect(plano(integral())).toMatch(patron);
  });

  test('designa a la persona que tramita las solicitudes (artículo 29)', () => {
    expect(plano(integral())).toMatch(/persona designada para tramitar.*Raul Francisco/i);
  });

  test.each([
    ['respuesta en 20 días hábiles', /20 días hábiles/],
    ['efectividad en 15 días hábiles', /15 días hábiles siguientes/],
    ['una sola ampliación', /ampliar.*una sola vez/i],
    ['gratuidad con las únicas excepciones de costo', /gratuito.*reproducción, copias o envío/i],
    ['solicitud ante la Secretaría', /15 días hábiles siguientes.*Secretaría|Secretaría.*15 días hábiles/i],
    ['periodo de bloqueo en la cancelación', /bloqueo/i],
  ])('indica %s', (_regla, patron) => {
    expect(plano(integral())).toMatch(patron);
  });

  test('no promete borrados automáticos: la cancelación se atiende a mano', () => {
    expect(plano(integral())).toMatch(/no tiene una función para borrar/i);
    expect(aviso).not.toMatch(/se (borran|eliminan|borrarán|eliminarán) automáticamente/i);
  });
});

describe('afirmaciones sobre el sistema (FR-026)', () => {
  const ambos = plano(`${terminos}\n${aviso}`);

  test.each([
    ['política de contraseñas', /al menos 8 caracteres.*mayúscula.*minúscula.*número/i],
    ['alojamiento fuera de México', /fuera de México/],
    ['HTTPS en tránsito', /HTTPS/],
    ['límite de intentos', /10 intentos fallidos.*15 minutos/i],
  ])('describe %s', (_afirmacion, patron) => {
    expect(ambos).toMatch(patron);
  });

  test('declara que los pagos digitales son simulados y no registran dinero real', () => {
    expect(plano(terminos)).toMatch(/pagos? digital(es)?.*simulad.*no.*dinero real/i);
  });

  test('declara los recursos que el navegador puede pedir a Google', () => {
    // La compilación que se publica sirve el motor gráfico desde el propio sitio.
    expect(plano(integral())).toMatch(/solicitar tipografías a servidores de Google/);
    expect(plano(integral())).not.toMatch(/componentes gráficos/);
  });

  test('no promete que la administración pueda cambiar contraseñas', () => {
    expect(plano(terminos)).toMatch(/todavía no tiene una pantalla para cambiar la contraseña/i);
    expect(plano(terminos)).toMatch(/administración, que puede desactivar la cuenta/i);
    expect(plano(terminos)).not.toMatch(/solicitarlo a la administración/i);
  });

  test('no afirma medidas que no existen', () => {
    expect(ambos).not.toMatch(/helmet|doble factor|dos factores|cifrado de extremo a extremo/i);
  });
});
