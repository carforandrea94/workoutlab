import { PuntoMisura, dataBreve, dataLunga, numeroIt, uguale, variazioneIt } from './grafico-andamento.util';

/**
 * Il massimale stimato nel tempo, nel foglio del carico.
 *
 * Il massimale cambia una volta a settimana (vedi massimale-settimanale.util),
 * e la differenza fra due settimane e' un numero che una settimana storta basta
 * a girare. Le ultime settimane in fila dicono se si sta salendo davvero. Ogni
 * punto e' il massimale di una settimana chiusa, quello che tenne in testa al
 * foglio da quel lunedi' in poi; la data del punto e' il lunedi'.
 */

/** Quante settimane si guardano: abbastanza per una tendenza, poche per stare in un foglio. */
export const SETTIMANE_STORIA = 10;
/** Sotto questi punti una linea non dice niente che la riga del foglio non dica gia'. */
export const PUNTI_STORIA = 3;

/** Le ultime settimane con un massimale, dalla piu' vecchia. Le settimane arrivano dalla piu' vecchia. */
export function storiaDelMassimale(settimane: readonly { lunedi: string; value: number }[]): PuntoMisura[] {
  const punti: PuntoMisura[] = [];
  for (const s of settimane) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(s.lunedi) && Number.isFinite(s.value)) punti.push({ date: s.lunedi, value: s.value });
  }
  return punti.slice(-SETTIMANE_STORIA);
}

export interface TestiStoria {
  /** "Nelle ultime 10 settimane". */
  quante: string;
  /** "+5,4 kg dal 24 ago", o "uguale al 24 ago". */
  cambio: string;
  /** Per lo screen reader, al posto del disegno. */
  descrizione: string;
}

/** Le scritte intorno alla linea; null se i punti non bastano per disegnarla. */
export function testiStoria(storia: readonly PuntoMisura[]): TestiStoria | null {
  if (storia.length < PUNTI_STORIA) return null;
  const primo = storia[0];
  const ultimo = storia[storia.length - 1];
  const conAnno = primo.date.slice(0, 4) !== ultimo.date.slice(0, 4);
  const dal = dataBreve(primo.date, conAnno);
  const diff = ultimo.value - primo.value;
  return {
    quante: `Nelle ultime ${storia.length} settimane`,
    cambio: uguale(diff) ? `uguale al ${dal}` : `${variazioneIt(diff)} kg dal ${dal}`,
    descrizione: `Massimale stimato nelle ultime ${storia.length} settimane: `
      + `da ${numeroIt(primo.value)} kg la settimana del ${dataLunga(primo.date)} a ${numeroIt(ultimo.value)} kg la settimana del ${dataLunga(ultimo.date)}`
  };
}

/**
 * Le stesse scritte quando si legge un punto solo (col dito, col mouse o con le
 * frecce): a sinistra la settimana (dal suo lunedi') e il massimale di allora, a
 * destra quanto e' cambiato dalla prima. Come la testata di Andamento, in
 * piccolo. Per lo screen reader, il giorno per esteso.
 */
export function testiPunto(storia: readonly PuntoMisura[], i: number): { quando: string; cambio: string; voce: string } | null {
  const p = storia[i];
  if (!p) return null;
  const primo = storia[0];
  const conAnno = primo.date.slice(0, 4) !== storia[storia.length - 1].date.slice(0, 4);
  const diff = p.value - primo.value;
  const dal = dataBreve(primo.date, conAnno);
  return {
    quando: `Settimana del ${dataBreve(p.date, conAnno)} · ${numeroIt(p.value)} kg`,
    cambio: i === 0 ? 'prima settimana' : uguale(diff) ? `uguale al ${dal}` : `${variazioneIt(diff)} kg dal ${dal}`,
    voce: `Settimana del ${dataLunga(p.date)}: ${numeroIt(p.value)} kg`
  };
}
