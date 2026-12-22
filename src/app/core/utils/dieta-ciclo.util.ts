import { giorniTra } from './date.util';

/**
 * Come si seguono i piani della dieta.
 *
 * - ON/OFF: i piani sono alternative (Giorno ON, Giorno OFF, Rifeed...) e il
 *   giorno lo sceglie chi mangia, di solito in base all'allenamento. L'app non
 *   ne indica nessuno.
 * - Ciclica: i piani sono una sequenza (Giorno 1, Giorno 2, Giorno 3...) che
 *   va col calendario dal primo giorno del ciclo: ogni giorno il piano dopo, e
 *   dopo l'ultimo si riparte dal primo, che si segnino i pasti o no.
 *
 * Il tipo e il primo giorno si scelgono nel builder. Un protocollo senza tipo
 * (tutti quelli creati prima) e' ON/OFF, cioe' come prima.
 */
export type TipoDieta = 'onoff' | 'ciclica';

export interface CicloDieta {
  tipo: TipoDieta;
  /** yyyy-mm-dd, il giorno del primo piano; solo per la ciclica. */
  inizio: string | null;
}

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Il tipo letto dal protocollo: quello che non si capisce e' ON/OFF. */
export function normalizzaCiclo(tipo: unknown, inizio: unknown): CicloDieta {
  if (tipo !== 'ciclica') return { tipo: 'onoff', inizio: null };
  return { tipo: 'ciclica', inizio: typeof inizio === 'string' && DATA.test(inizio) ? inizio : null };
}

/** Dove si e' nel ciclo oggi. */
export type PosizioneCiclo =
  /** Il piano di oggi (0 = il primo) e quello di domani. */
  | { stato: 'oggi'; indice: number; domani: number }
  /** Il ciclo comincia piu' avanti: fino ad allora nessun piano e' "di oggi". */
  | { stato: 'non-iniziato'; inizio: string };

/**
 * Il piano di oggi in una dieta ciclica di `quanti` piani. Null per ON/OFF,
 * senza piani o senza un primo giorno valido: li' l'app non ne indica nessuno.
 */
export function posizioneNelCiclo(ciclo: CicloDieta, quanti: number, oggi: string): PosizioneCiclo | null {
  if (ciclo.tipo !== 'ciclica' || !ciclo.inizio || quanti < 1 || !DATA.test(oggi)) return null;
  const giorni = giorniTra(ciclo.inizio, oggi);
  if (giorni < 0) return { stato: 'non-iniziato', inizio: ciclo.inizio };
  const indice = giorni % quanti;
  return { stato: 'oggi', indice, domani: (indice + 1) % quanti };
}

/**
 * Nella dieta ON/OFF, quale piano si segue nei giorni di allenamento e quale in
 * quelli di riposo. I piani hanno un nome libero ("Giorno ON", "Rifeed",
 * "Vacanza"...), quindi quali sono i due lo dice l'utente nel builder. Chi non
 * l'ha detto (tutti i protocolli di prima) ha comunque la risposta, se i nomi
 * parlano: "ON" per l'allenamento, "OFF" per il riposo. Gli altri piani non si
 * consigliano mai: li sceglie chi mangia.
 */
export interface ScelteOnOff {
  /** Il piano dei giorni di allenamento. undefined = non scelto (si legge dal nome), null = scelto "nessuno". */
  allenamento?: string | null;
  /** Il piano dei giorni di riposo, come sopra. */
  riposo?: string | null;
}

export interface PianiOnOff {
  allenamento: string | null;
  riposo: string | null;
}

/** Cosa scrive il nome di un piano: ON (o OFF) come parola intera, in qualunque maiuscola. */
function dalNome(piani: readonly { id: string; name: string }[], parola: RegExp): string | null {
  return piani.find(p => parola.test(p.name ?? ''))?.id ?? null;
}

export function pianiOnOff(piani: readonly { id: string; name: string }[], scelte?: ScelteOnOff | null): PianiOnOff {
  const esiste = (id: unknown): id is string => typeof id === 'string' && piani.some(p => p.id === id);
  const risolvi = (scelto: string | null | undefined, parola: RegExp): string | null => {
    if (scelto === null) return null;
    return esiste(scelto) ? scelto : dalNome(piani, parola);
  };
  const allenamento = risolvi(scelte?.allenamento, /\bon\b/i);
  const riposo = risolvi(scelte?.riposo, /\boff\b/i);
  // Lo stesso piano non puo' valere per tutti e due: vince l'allenamento.
  return { allenamento, riposo: riposo !== null && riposo === allenamento ? null : riposo };
}
