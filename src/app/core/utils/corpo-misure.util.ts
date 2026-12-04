import { Sex } from '../models/user.model';
import { MeasureCategory, MeasurementKey } from '../../models/measurement.model';

/** Il corpo si vede di fronte o di schiena. */
export type LatoCorpo = 'f' | 'b';

/** I gruppi di misure che hanno dei punti sul corpo: il peso e' uno solo e non sta in nessun punto. */
export type GruppoCorpo = Extract<MeasureCategory, 'centimetri' | 'pliche'>;

/**
 * Dove sta una misura sull'immagine del corpo, in percentuale (x dalla sinistra,
 * y dall'alto), misurata sul contorno di ogni corpo.
 *  - `p`: il pallino;
 *  - `t`: gli estremi della fettuccia [x1, y1, x2, y2], per le circonferenze;
 *  - `a`: l'inclinazione della piega da pizzicare, in gradi (0 = verticale, positivo = la
 *    cima va a destra), per le pliche. `null`: nessun segno, perche' la plica lombare non
 *    ha un punto standard e lo indica il coach.
 */
export interface PuntoCorpo {
  p: readonly [number, number];
  t?: readonly [number, number, number, number];
  a?: number | null;
}

export type PuntiDelLato = Partial<Record<MeasurementKey, PuntoCorpo>>;

/** Larghezza e altezza delle immagini: i punti in percentuale si portano su queste unita' per disegnare nell'SVG. */
export const CORPO_LARGHEZZA = 1365;
export const CORPO_ALTEZZA = 2048;
/** Il rapporto fra larghezza e altezza dell'immagine: e' quello del riquadro che la contiene. */
export const CORPO_ASPETTO = CORPO_LARGHEZZA / CORPO_ALTEZZA;
/** Quanto e' lunga, nelle unita' dell'SVG, meta' della piega disegnata per una plica. */
export const MEZZA_PIEGA = 78;

export const PUNTI_CORPO: Record<Sex, Record<LatoCorpo, PuntiDelLato>> = {
  m: {
    f: {
      cmSpalle: { p: [27.0, 26.0], t: [27.0, 26.0, 72.9, 26.0] },
      cmTorace: { p: [35.6, 29.4], t: [34.8, 29.4, 65.2, 29.4] },
      cmVita: { p: [37.7, 40.0], t: [37.0, 40.0, 62.7, 40.0] },
      cmFianchi: { p: [35.4, 50.0], t: [34.5, 50.0, 65.1, 50.0] },
      cmBicipiteDx: { p: [29.0, 34.0], t: [24.96, 32.98, 33.04, 35.02] },
      cmBicipiteSx: { p: [71.0, 34.0], t: [75.04, 32.98, 66.96, 35.02] },
      cmQuadricipiteDx: { p: [40.5, 58.0], t: [32.7, 58.0, 48.4, 58.0] },
      cmQuadricipiteSx: { p: [59.0, 58.0], t: [51.3, 58.0, 66.7, 58.0] },
      plicaPettorale: { p: [39.5, 27.6], a: 56 },
      plicaAddominale: { p: [45.4, 40.2], a: 0 },
      plicaIliaca: { p: [38.6, 44.0], a: -40 },
      plicaQuadricipite: { p: [40.5, 58.0], a: 0 }
    },
    b: {
      cmSpalle: { p: [73.0, 26.0], t: [26.5, 26.0, 73.7, 26.0] },
      cmTorace: { p: [64.4, 29.4], t: [34.8, 29.4, 65.2, 29.4] },
      cmVita: { p: [62.3, 40.0], t: [37.0, 40.0, 63.0, 40.0] },
      cmFianchi: { p: [64.6, 50.0], t: [34.4, 50.0, 65.6, 50.0] },
      plicaTricipite: { p: [71.6, 33.5], a: 0 },
      plicaSottoscapolare: { p: [58.0, 33.0], a: -45 },
      plicaLombare: { p: [57.5, 42.0], a: null }
    }
  },
  f: {
    f: {
      cmSpalle: { p: [33.3, 26.0], t: [32.6, 26.0, 67.9, 26.0] },
      cmTorace: { p: [39.6, 30.0], t: [38.8, 30.0, 61.5, 30.0] },
      cmVita: { p: [42.0, 39.0], t: [41.3, 39.0, 59.2, 39.0] },
      cmFianchi: { p: [36.9, 51.0], t: [36.0, 51.0, 64.4, 51.0] },
      cmBicipiteDx: { p: [34.6, 34.0], t: [31.3, 33.2, 37.9, 34.8] },
      cmBicipiteSx: { p: [65.4, 34.0], t: [68.7, 33.2, 62.1, 34.8] },
      cmQuadricipiteDx: { p: [41.9, 58.0], t: [35.2, 58.0, 48.6, 58.0] },
      cmQuadricipiteSx: { p: [58.4, 58.0], t: [51.6, 58.0, 65.2, 58.0] },
      plicaPettorale: { p: [41.5, 29.8], a: 56 },
      plicaAddominale: { p: [46.0, 40.5], a: 0 },
      plicaIliaca: { p: [41.0, 45.0], a: -40 },
      plicaQuadricipite: { p: [41.9, 58.0], a: 0 }
    },
    b: {
      cmSpalle: { p: [67.6, 26.0], t: [31.8, 26.0, 68.4, 26.0] },
      cmTorace: { p: [60.7, 30.0], t: [38.8, 30.0, 61.5, 30.0] },
      cmVita: { p: [58.5, 39.0], t: [41.3, 39.0, 59.2, 39.0] },
      cmFianchi: { p: [63.2, 51.0], t: [36.0, 51.0, 64.0, 51.0] },
      plicaTricipite: { p: [66.3, 33.5], a: 0 },
      plicaSottoscapolare: { p: [58.5, 33.0], a: -45 },
      plicaLombare: { p: [57.5, 42.5], a: null }
    }
  }
};

/** Un punto da disegnare: la chiave della misura, dov'e', e se e' una circonferenza o una plica. */
export interface PuntoVisibile {
  chiave: MeasurementKey;
  punto: PuntoCorpo;
}

/**
 * I punti che si vedono su un lato, per un gruppo: quelli del gruppo che hanno una
 * posizione su quel lato, nell'ordine del foglio del coach (`ordine`, di solito i
 * campi del gruppo). Torace, vita, fianchi e spalle si vedono da tutti e due i
 * lati; bicipiti e quadricipiti solo davanti; tricipite, sottoscapolare e lombare
 * solo dietro.
 */
export function puntiVisibili(sesso: Sex, lato: LatoCorpo, ordine: readonly MeasurementKey[]): PuntoVisibile[] {
  const sul = PUNTI_CORPO[sesso][lato];
  const fuori: PuntoVisibile[] = [];
  for (const chiave of ordine) {
    const punto = sul[chiave];
    if (punto) fuori.push({ chiave, punto });
  }
  return fuori;
}

/** I lati da cui si vede una misura: uno solo per bicipiti, quadricipiti, tricipite, sottoscapolare e lombare. */
export function latiDelSito(sesso: Sex, chiave: MeasurementKey): LatoCorpo[] {
  return (['f', 'b'] as const).filter(l => !!PUNTI_CORPO[sesso][l][chiave]);
}

/**
 * Il lato da mostrare per vedere una misura: quello attuale se la misura ci sta,
 * altrimenti l'altro. Una misura che non ha nessun punto (il peso) lascia il lato com'e'.
 */
export function latoPerVedere(sesso: Sex, chiave: MeasurementKey, attuale: LatoCorpo): LatoCorpo {
  const lati = latiDelSito(sesso, chiave);
  return lati.length === 0 || lati.includes(attuale) ? attuale : lati[0];
}

/** Dove si vede un gruppo: se da questo lato non c'e' niente, l'altro. */
export function latoDelGruppo(sesso: Sex, ordine: readonly MeasurementKey[], attuale: LatoCorpo): LatoCorpo {
  if (puntiVisibili(sesso, attuale, ordine).length) return attuale;
  return attuale === 'f' ? 'b' : 'f';
}

/**
 * Dx e Sx sono quelli della persona, non dello schermo: di fronte la sua destra sta
 * a sinistra di chi guarda, di schiena a destra.
 */
export function latiDellaPersona(lato: LatoCorpo): { sinistraSchermo: 'Dx' | 'Sx'; destraSchermo: 'Dx' | 'Sx' } {
  return lato === 'f' ? { sinistraSchermo: 'Dx', destraSchermo: 'Sx' } : { sinistraSchermo: 'Sx', destraSchermo: 'Dx' };
}

/** Gli estremi della piega da pizzicare, nelle unita' dell'SVG: una linea inclinata di `a` gradi attorno al pallino. */
export function piegaDa(punto: PuntoCorpo): { x1: number; y1: number; x2: number; y2: number } | null {
  if (punto.a === null || punto.a === undefined) return null;
  const x = punto.p[0] * CORPO_LARGHEZZA / 100;
  const y = punto.p[1] * CORPO_ALTEZZA / 100;
  const r = punto.a * Math.PI / 180;
  const dx = Math.sin(r) * MEZZA_PIEGA;
  const dy = Math.cos(r) * MEZZA_PIEGA;
  return { x1: x - dx, y1: y + dy, x2: x + dx, y2: y - dy };
}

/** Gli estremi della fettuccia, nelle unita' dell'SVG. */
export function fettucciaDa(punto: PuntoCorpo): { x1: number; y1: number; x2: number; y2: number } | null {
  if (!punto.t) return null;
  const [x1, y1, x2, y2] = punto.t;
  const kx = CORPO_LARGHEZZA / 100;
  const ky = CORPO_ALTEZZA / 100;
  return { x1: x1 * kx, y1: y1 * ky, x2: x2 * kx, y2: y2 * ky };
}

/**
 * Da che lato di un pallino sta l'etichetta con nome e valore: i pallini vicini al bordo
 * la aprono verso il centro, perche' non esca dallo schermo.
 */
export function ancoraEtichetta(x: number): 'sinistra' | 'destra' | 'centro' {
  return x > 62 ? 'destra' : x < 38 ? 'sinistra' : 'centro';
}

/** Il nome del file dell'immagine, in public/corpo: sesso, lato e tema. */
export function immagineCorpo(sesso: Sex, lato: LatoCorpo, chiaro: boolean): string {
  return `corpo/${sesso === 'm' ? 'uomo' : 'donna'}-${lato === 'f' ? 'fronte' : 'retro'}-${chiaro ? 'chiaro' : 'scuro'}.webp`;
}

/** Il massimo che una misura puo' valere, per unita': oltre e' quasi certamente un errore di battitura. */
export const LIMITE_MISURA: Readonly<Record<string, number>> = { cm: 250, mm: 80 };

export type EsitoMisura = { ok: true; testo: string; valore: number } | { ok: false; errore: string };

/**
 * Il numero scritto nel foglio, controllato. Si accetta la virgola o il punto; si salva
 * con la virgola, come le altre misure (vedi MeasurementDataService.parseMeasureValue).
 * Fra 1 e il limite dell'unita': piu' piccolo non e' una circonferenza ne' una plica.
 */
export function validaMisura(scritto: string, unita: string): EsitoMisura {
  const limite = LIMITE_MISURA[unita] ?? 250;
  const esempio = unita === 'mm' ? '12,5' : '82,5';
  const pulito = scritto.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(pulito)) return { ok: false, errore: `Scrivi un numero, per esempio ${esempio}.` };
  const n = Math.round(parseFloat(pulito) * 100) / 100;
  if (n < 1 || n > limite) return { ok: false, errore: `Scrivi un numero fra 1 e ${limite}, per esempio ${esempio}.` };
  return { ok: true, testo: String(n).replace('.', ','), valore: n };
}
