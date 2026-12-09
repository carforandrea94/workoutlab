import { EsercizioSalvato, PerformedSet, esercizioFatto, numeroSevero, oneRepMaxOf } from './load-estimate.util';
import { mondayISO } from './date.util';
import { weekRangeLabel } from './week-history.util';

/**
 * Il massimale di un esercizio, aggiornato a fine settimana.
 *
 * Prima il massimale veniva dall'ultima seduta DI QUEL GIORNO e cambiava a ogni
 * salvataggio (e, durante l'allenamento, a ogni serie spuntata): un 4 x 12
 * comodo del giovedi' lo abbassava sotto il 5 x 5 pesante del lunedi', e lo
 * stesso esercizio, in due giorni diversi, aveva due massimali. Un numero da
 * cui leggere percentuali e pesi non deve muoversi sotto i piedi.
 *
 * Ora e' uno per esercizio (per nome), e si ricalcola una volta a settimana:
 *  - si prendono tutte le serie fatte in una settimana di calendario
 *    (lunedi'-domenica), di TUTTI i giorni di allenamento in cui l'esercizio c'e';
 *  - il massimale della settimana e' quello della serie migliore fra tutte, cioe'
 *    quella che stima il massimale piu' alto (vedi oneRepMaxOf);
 *  - vale dal lunedi' dopo: finche' la settimana e' in corso resta quello della
 *    piu' recente settimana CHIUSA in cui l'esercizio e' stato fatto. Salvare una
 *    seduta, o spuntare una serie, non lo sposta;
 *  - una settimana senza l'esercizio non lo azzera: resta l'ultimo calcolato.
 */

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Una seduta salvata, per quello che serve qui: la data e gli esercizi con le serie. */
export interface SedutaPerMassimale {
  date: string;
  exercises: { name: string; sets: EsercizioSalvato['sets'] }[];
}

/** Una serie letta come coppia peso/ripetizioni, e se viene dal primo blocco di un cluster. */
export interface CoppiaLetta {
  coppia: PerformedSet;
  primoBlocco: boolean;
}

/**
 * Le serie di un esercizio, in una seduta, come osservazioni per la stima: una
 * per serie fatta. Niente se l'esercizio in quella seduta non e' stato fatto.
 *
 * Una serie a cluster si legge dal suo PRIMO blocco: e' l'unico fatto a muscolo
 * fresco, come una serie dritta. Dopo, la pausa di venti o trenta secondi non
 * basta a recuperare, e i blocchi che seguono direbbero un massimale piu' basso
 * del vero. Il carico e le ripetizioni della serie sono invece riassunti scritti
 * per essere letti ("5+5+3", "62,5-55"), non numeri: quelli restano fuori.
 *
 * Su un esercizio a cluster (`cluster`) una serie senza blocchi non e' il lavoro
 * che si fa: e' una seduta vecchia, di prima del cluster. Un 3 x 5 rimasto li'
 * diventava "massimale 3,5 kg" sotto un esercizio caricato a 30.
 *
 * E si leggono solo i numeri interi e puliti (numeroSevero): parseFloat da
 * "5+5+3" cava 5 senza battere ciglio, un numero che sembra una serie vera e
 * non lo e'.
 */
export function coppieDellEsercizio(ex: EsercizioSalvato, cluster: boolean): CoppiaLetta[] {
  if (!esercizioFatto(ex)) return [];
  const fuori: CoppiaLetta[] = [];
  for (const sr of ex.sets) {
    if (sr.blocks?.length) {
      const primo = sr.blocks[0];
      // Un primo blocco non fatto porta i valori proposti, non quelli veri.
      if (primo?.done === false) continue;
      const load = numeroSevero(primo?.load);
      const reps = numeroSevero(primo?.reps);
      if (load === null || reps === null) continue;
      fuori.push({ coppia: { load, reps }, primoBlocco: true });
      continue;
    }
    if (cluster) continue;
    // Una serie non segnata come fatta non e' una serie fatta.
    if (sr.done === false) continue;
    const load = numeroSevero(sr.load);
    const reps = numeroSevero(sr.reps);
    if (load !== null && reps !== null) fuori.push({ coppia: { load, reps }, primoBlocco: false });
  }
  return fuori;
}

/** Il massimale di una settimana chiusa: da dove viene, e in quale seduta. */
export interface MassimaleDellaSettimana<T extends SedutaPerMassimale = SedutaPerMassimale> {
  /** Il lunedi' della settimana, ISO. */
  lunedi: string;
  /** "22 – 28 nov". */
  settimana: string;
  value: number;
  /** La serie migliore della settimana: il numero non si giudica senza. */
  from: PerformedSet;
  primoBlocco: boolean;
  /** La seduta in cui e' stata fatta quella serie: data, e (per la fatica dell'ordine) tutto il resto. */
  seduta: T;
}

/**
 * Il massimale di un esercizio per ogni settimana CHIUSA in cui e' stato fatto,
 * dalla piu' vecchia. Le settimane da `oggi` in poi (la corrente e le future) non
 * ci sono: il numero cambia quando una settimana finisce, non prima.
 *
 * `sedute` sono quelle di tutti i giorni di allenamento, in qualunque ordine.
 * Una settimana in cui l'esercizio non e' stato fatto, o senza una serie
 * attendibile (oltre le ripetizioni che si stimano, o senza numeri veri), non
 * compare: il massimale resta quello della piu' recente che c'e'.
 */
export function massimaliSettimanali<T extends SedutaPerMassimale>(
  sedute: readonly T[], nome: string, cluster: boolean, oggi: string
): MassimaleDellaSettimana<T>[] {
  const lunediCorrente = mondayISO(oggi);
  const perSettimana = new Map<string, { coppia: PerformedSet; primoBlocco: boolean; seduta: T }[]>();
  for (const s of sedute) {
    if (!DATA.test(s.date)) continue;
    const lunedi = mondayISO(s.date);
    if (lunedi >= lunediCorrente) continue;
    const ex = s.exercises.find(e => e.name === nome);
    if (!ex) continue;
    const dentro = coppieDellEsercizio(ex, cluster);
    if (!dentro.length) continue;
    const lista = perSettimana.get(lunedi) ?? [];
    for (const d of dentro) lista.push({ ...d, seduta: s });
    perSettimana.set(lunedi, lista);
  }

  const fuori: MassimaleDellaSettimana<T>[] = [];
  for (const lunedi of [...perSettimana.keys()].sort()) {
    const osservazioni = perSettimana.get(lunedi)!;
    const stima = oneRepMaxOf(osservazioni.map(o => o.coppia));
    if (!stima) continue;
    // La serie migliore e' un oggetto della lista che le abbiamo dato: da li' si risale alla seduta.
    const origine = osservazioni.find(o => o.coppia === stima.from)!;
    fuori.push({
      lunedi, settimana: weekRangeLabel(lunedi), value: stima.value, from: stima.from,
      primoBlocco: origine.primoBlocco, seduta: origine.seduta
    });
  }
  return fuori;
}
