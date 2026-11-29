/**
 * Fechas de la carga de demostración (009-despliegue-cumplimiento, T082; FR-033;
 * data-model.md, «Fechas»). Funciones puras.
 *
 * Trabaja con la hora «de pared» de la base (texto `AAAA-MM-DD HH:MM:SS`), sin
 * conversiones de zona: los cálculos se hacen en tiempo universal solo como
 * aritmética de calendario.
 */

const DAY = 24 * 60 * 60 * 1000;

const toDateText = (time) => new Date(time).toISOString().slice(0, 10);
const toDateTimeText = (time) => new Date(time).toISOString().slice(0, 19).replace('T', ' ');
const toTime = (text) => Date.parse(`${text.replace(' ', 'T')}${text.length === 10 ? 'T00:00:00' : ''}Z`);

/** Valida la fecha de `--fecha` (`AAAA-MM-DD` real). */
export function parseDate(text) {
  const valid =
    /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(toTime(text)) && toDateText(toTime(text)) === text;
  if (!valid) {
    throw new Error('--fecha debe ser una fecha real con el formato AAAA-MM-DD, por ejemplo --fecha=2026-11-30.');
  }
  return text;
}

/**
 * Calendario de una carga.
 * @param {{ now: string, reference: string }} base Hora actual de la base y fecha de referencia.
 * Los hechos históricos se calculan respecto del menor entre ahora y la
 * referencia (nunca quedan en el futuro); las citas y los mantenimientos, respecto
 * de la referencia.
 */
export function buildCalendar({ now, reference }) {
  const referenceDay = toTime(reference);
  // Si la referencia ya pasó, el límite es el final de ese día.
  const anchor = Math.min(toTime(now), referenceDay + DAY - 1000);
  const anchorDay = toTime(toDateText(anchor));
  const [year, month] = toDateText(anchor).split('-').map(Number);
  const firstOfMonth = Date.UTC(year, month - 1, 1);

  const resolve = ({ month: which, day, daysBefore, hour }) => {
    let date;
    if (which === 'previous') date = Date.UTC(year, month - 2, day);
    else if (which === 'current') date = Math.max(anchorDay - daysBefore * DAY, firstOfMonth);
    else date = anchorDay - daysBefore * DAY;
    return Math.min(date + hour * 60 * 60 * 1000, anchor);
  };

  return {
    /** Momento de un hecho histórico (ver data.mjs). */
    at: (moment) => toDateTimeText(resolve(moment)),
    /** Día situado a `offset` días de la referencia. */
    onDay: (offset) => toDateText(referenceDay + offset * DAY),
    /** Momento del inventario inicial y de las altas previas a cualquier orden. */
    opening: toDateTimeText(resolve({ month: 'previous', day: 1, hour: 8 })),
  };
}
