export interface MuscleInfo {
  color: string;
  dim: string;
}

/**
 * Serie a cluster: UNA serie spezzata in blocchi con una pausa breve dentro.
 *
 * Il numero davanti alla x resta il numero di SERIE ("4x8+8" = quattro serie
 * fatte cosi'), quindi il cluster descrive com'e' fatta una serie sola.
 *
 * Due forme, e la differenza non e' cosmetica:
 * - `fixed`: i blocchi sono scritti. "8+8" e' 8 ripetizioni, pausa, altre 8.
 * - `open`: a esaurimento. "5+30\"" e' un blocco da 5 con 30" di pausa,
 *   ripetuto finche' ne escono. Quanti siano lo decide la palestra, non il
 *   foglio: il piano non puo' saperlo e non deve fingere di saperlo.
 */
export interface ClusterSpec {
  /** Ripetizioni di ogni blocco. In `open` ce n'e' uno solo, che si ripete. */
  blocks: number[];
  /** Pausa dentro la serie, in secondi. E' un minimo, non un massimo. */
  restSec: number;
  end: 'fixed' | 'open';
}

export interface Exercise {
  name: string;
  scheme: 'wave' | 'plain';
  sets: number;
  muscle: string;
  text?: string;
  reps?: (number | string)[];
  note?: string;
  /** Solo per scheme 'wave': progressione settimanale specifica di questo esercizio. */
  weekPlan?: WeekPlan[];
  /** Assente sulle serie normali: ogni serie e' un blocco solo. */
  cluster?: ClusterSpec;
}

export interface Day {
  id: string;
  label: string;
  rec: string;
  ex: Exercise[];
}

export interface WeekPlan {
  sets: number;
  /** Un numero, o un intervallo come "6-8" quando il coach lo scrive cosi'. */
  reps: number | string;
}

export interface ExerciseState {
  loads: (string | null)[];
  reps: (string | null)[];
  done: boolean[];
}

/** Un blocco di una serie a cluster, come e' stato davvero fatto. */
export interface PerformedBlock {
  load: string | null;
  reps: string | null;
  done: boolean;
}

export interface PerformedSetRecord {
  load: string | null;
  reps: string | null;
  done: boolean;
  /**
   * Solo sulle serie a cluster: i blocchi, uno per uno. `reps` resta il
   * riassunto leggibile ("8+8"), ma chi conta i chili o cerca un record deve
   * guardare qui: parseFloat("8+8") darebbe 8, cioe' meta' del lavoro fatto.
   */
  blocks?: PerformedBlock[];
}

export interface WorkoutSession {
  dayId: string;
  dayLabel: string;
  date: string;
  exercises: {
    name: string;
    sets: PerformedSetRecord[];
  }[];
  /** Durata della sessione in secondi. Assente nelle sedute salvate prima di
   *  questa feature: dove manca, la durata semplicemente non viene mostrata. */
  durationSec?: number;
}

/**
 * Seduta utilizzabile a partire dal documento cosi' com'e' su Firestore.
 *
 * Serve perche' un documento puo' essere incompleto — una scrittura
 * interrotta, un campo aggiunto dopo, un documento finito li' per sbaglio — e
 * chi legge non deve difendersi da ogni singolo campo. Prima non era cosi': un
 * solo documento senza `exercises` faceva esplodere la reduce che conta le
 * serie, e con lei l'INTERO storico, che mostrava "Errore nel caricamento"
 * come se non ci fosse piu' niente.
 *
 * Senza data la seduta non si puo' collocare in nessuna settimana e non si
 * puo' nemmeno mostrare: quella si scarta. Tutto il resto si ricostruisce
 * vuoto, cosi' la seduta compare comunque nell'elenco e la si puo' aprire o
 * cancellare.
 */
export function normalizeSession(raw: any): WorkoutSession | null {
  if (!raw || typeof raw.date !== 'string' || !raw.date) return null;

  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  const exercises = (Array.isArray(raw.exercises) ? raw.exercises : []).map((ex: any) => ({
    name: typeof ex?.name === 'string' ? ex.name : '',
    sets: (Array.isArray(ex?.sets) ? ex.sets : []).map((set: any) => {
      const out: PerformedSetRecord = {
        load: text(set?.load),
        reps: text(set?.reps),
        done: !!set?.done
      };
      // I blocchi ci sono solo sulle serie a cluster, e solo da quando i
      // cluster esistono: una seduta di prima non ne ha, e va letta uguale.
      if (Array.isArray(set?.blocks) && set.blocks.length) {
        out.blocks = set.blocks.map((b: any) => ({
          load: text(b?.load), reps: text(b?.reps), done: !!b?.done
        }));
      }
      return out;
    })
  }));

  const session: WorkoutSession = {
    dayId: typeof raw.dayId === 'string' ? raw.dayId : '',
    dayLabel: typeof raw.dayLabel === 'string' ? raw.dayLabel : '',
    date: raw.date,
    exercises
  };
  // Le sedute salvate prima del cronometro non hanno la durata: il campo resta
  // assente invece di diventare uno zero che sembrerebbe una seduta lampo.
  if (typeof raw.durationSec === 'number' && raw.durationSec > 0) session.durationSec = raw.durationSec;
  return session;
}

import { RmRow } from '../core/utils/load-estimate.util';

/**
 * Il peso che corrisponde alla percentuale scelta per tutto il programma.
 *
 * `reps` sono le ripetizioni che a quella percentuale escono davvero, secondo
 * la stessa formula: una percentuale fissa e le ripetizioni scritte dal coach
 * possono contraddirsi, e questo numero e' l'unico modo per accorgersene.
 */
export interface ProgramLoad {
  percent: number;
  load: number;
  reps: number;
}

export interface ExInsight {
  lastText: string;
  /** Il massimale stimato dell'ultima settimana chiusa, gia' scritto per chi legge. */
  oneRmText: string | null;
  /** Lo stesso massimale in numeri, per il foglio del massimale: il valore, la
   *  serie da cui viene (peso e ripetizioni), il giorno di quella serie ("12/10",
   *  vuoto se non c'e'), la settimana che lo ha dato ("30 nov – 6 dic") e quanto
   *  e' cambiato dal massimale della settimana prima (null se non c'e').
   *  `blocco` dice che la serie e' il primo blocco di un cluster. */
  oneRm: { value: number; load: number; reps: number; data: string; settimana: string; delta: number | null; blocco: boolean } | null;
  /** Il carico per ogni numero di ripetizioni, da 1 a 15. */
  rmRows: RmRow[] | null;
  /** Il peso alla percentuale scelta per il programma. null se la percentuale
   *  e' spenta, o se di questo esercizio non c'e' un massimale stimato. */
  programLoad: ProgramLoad | null;
  /**
   * Quando oggi davanti a questo esercizio ci sono piu' esercizi dello stesso
   * gruppo di quanti ce n'erano nella seduta da cui viene il massimale: di
   * quanto scendono i pesi stimati (in percento) e perche'. null: nessuna
   * correzione (vedi fatica.util).
   */
  fatica: { percento: number; motivo: string } | null;
  /**
   * Il massimale stimato nelle ultime settimane chiuse, dalla piu' vecchia (vedi
   * storia-massimale.util): la linea sotto il massimale, nel foglio.
   */
  storiaMassimale: { date: string; value: number }[];
}
