import { addDaysISO } from './week-history.util';

/**
 * Il calendario degli allenamenti: quali giorni ci si allena e con quale
 * allenamento della scheda.
 *
 * E' una mappa data -> id del giorno della scheda ("day0", "day1"...): ci sono
 * solo i giorni in cui ci si allena, e un giorno senza voce e' di riposo. Gli id
 * dei giorni sono posizionali: se il coach riordina la scheda, una data punta al
 * nuovo allenamento in quella posizione, come per le bozze e le sedute.
 *
 * Un mese e' "pianificato" quando ha almeno un allenamento. Per la dieta un
 * giorno senza voce e' sempre di riposo: in un mese pianificato perche' lo si e'
 * deciso, in uno mai toccato perche' non c'e' altro da dire, e il piano del
 * riposo e' quello che non si sbaglia. La Dieta lo dice, e invita a scegliere i
 * giorni in cui ci si allena.
 *
 * Si cambia da oggi in avanti: il passato e' storia, lo dicono le sedute salvate.
 */
export type Calendario = Readonly<Record<string, string>>;

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MESE = /^\d{4}-\d{2}$/;

export function dataValida(s: unknown): s is string {
  return typeof s === 'string' && DATA.test(s);
}

/** "2026-12" dalla data "2026-12-23". */
export function meseDi(data: string): string {
  return data.slice(0, 7);
}

/** Il mese prima (-1) o dopo (+1): "2026-12" -> "2027-01". */
export function meseVicino(mese: string, passo: number): string {
  if (!MESE.test(mese)) return mese;
  const [y, m] = mese.split('-').map(Number);
  const d = new Date(y, m - 1 + passo, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const NOME_MESE = new Intl.DateTimeFormat('it-IT', { month: 'long' });

/** "Dicembre": il nome del mese, con la maiuscola. */
export function nomeMese(mese: string): string {
  if (!MESE.test(mese)) return mese;
  const [y, m] = mese.split('-').map(Number);
  const nome = NOME_MESE.format(new Date(y, m - 1, 1));
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

/** "Dicembre 2026". */
export function nomeMeseConAnno(mese: string): string {
  return MESE.test(mese) ? `${nomeMese(mese)} ${mese.slice(0, 4)}` : mese;
}

/**
 * Le caselle del mese, a righe di sette dal lunedi': le date, e null dove la
 * riga comincia prima del primo o finisce dopo l'ultimo. Un mese di cinque
 * settimane ha 35 caselle, di sei 42.
 */
export function celleDelMese(mese: string): (string | null)[] {
  if (!MESE.test(mese)) return [];
  const [y, m] = mese.split('-').map(Number);
  const prima = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const giorni = new Date(y, m, 0).getDate();
  const celle: (string | null)[] = Array.from({ length: prima }, () => null);
  for (let d = 1; d <= giorni; d++) celle.push(`${mese}-${String(d).padStart(2, '0')}`);
  while (celle.length % 7 !== 0) celle.push(null);
  return celle;
}

/** Il giorno ha un allenamento in programma. */
export function allenamentoDel(cal: Calendario, data: string): string | null {
  return cal[data] ?? null;
}

/** Il mese ha almeno un allenamento: da li' in poi un giorno senza voce e' riposo. */
export function pianificato(cal: Calendario, mese: string): boolean {
  const prefisso = mese + '-';
  return Object.keys(cal).some(d => d.startsWith(prefisso) && !!cal[d]);
}

/** Si cambia da oggi in avanti. */
export function modificabile(data: string, oggi: string): boolean {
  return dataValida(data) && dataValida(oggi) && data >= oggi;
}

export type StatoGiorno = 'fatto' | 'oggi' | 'saltato' | 'in-programma' | 'riposo';

/**
 * Com'e' un giorno. Una seduta salvata lo rende "fatto" anche se non era in
 * programma: ci si e' allenati. Un allenamento in programma passato e senza
 * seduta e' "saltato", detto senza rimproveri: e' solo com'e' andata.
 */
export function statoDelGiorno(data: string, oggi: string, cal: Calendario, fatti: ReadonlySet<string>): StatoGiorno {
  if (fatti.has(data)) return 'fatto';
  if (!cal[data]) return 'riposo';
  if (data === oggi) return 'oggi';
  return data < oggi ? 'saltato' : 'in-programma';
}

export interface GiornoDelMese {
  data: string;
  /** 1-31. */
  numero: number;
  stato: StatoGiorno;
  /** L'allenamento in programma, o null per il riposo. */
  dayId: string | null;
  modificabile: boolean;
  /** E' il giorno di oggi, qualunque sia il suo stato: anche un giorno di riposo va segnato. */
  oggi: boolean;
}

/** Il mese casella per casella: null dove la griglia e' vuota. */
export function giorniDelMese(mese: string, oggi: string, cal: Calendario, fatti: ReadonlySet<string>): (GiornoDelMese | null)[] {
  return celleDelMese(mese).map(data => data === null ? null : {
    data,
    numero: Number(data.slice(8)),
    stato: statoDelGiorno(data, oggi, cal, fatti),
    dayId: cal[data] ?? null,
    modificabile: modificabile(data, oggi),
    oggi: data === oggi
  });
}

export interface RiepilogoMese {
  /** Gli allenamenti in programma nel mese. */
  programmati: number;
  /** Fra quelli, i fatti. */
  fatti: number;
}

export function riepilogoDelMese(cal: Calendario, mese: string, fatti: ReadonlySet<string>): RiepilogoMese {
  const prefisso = mese + '-';
  const date = Object.keys(cal).filter(d => d.startsWith(prefisso) && !!cal[d]);
  return { programmati: date.length, fatti: date.filter(d => fatti.has(d)).length };
}

/** Le modifiche da scrivere: per ogni data il nuovo allenamento, o null per il riposo. */
export type Modifiche = Record<string, string | null>;

/** Dare un allenamento (o il riposo) a un giorno. Vuota se il giorno non si cambia o e' gia' cosi'. */
export function dai(cal: Calendario, data: string, dayId: string | null, oggi: string): Modifiche {
  if (!modificabile(data, oggi)) return {};
  return (cal[data] ?? null) === dayId ? {} : { [data]: dayId };
}

/** I giorni di una colonna (0 = lunedi') del mese che si possono cambiare, cioe' da oggi in avanti. */
export function giorniDellaColonna(mese: string, colonna: number, oggi: string): string[] {
  return celleDelMese(mese).filter((data, i): data is string => data !== null && i % 7 === colonna && modificabile(data, oggi));
}

/** Dare lo stesso a tutti i giorni di una colonna (0 = lunedi') del mese, da oggi in avanti. */
export function daiAColonna(cal: Calendario, mese: string, colonna: number, dayId: string | null, oggi: string): Modifiche {
  return daiAMolti(cal, giorniDellaColonna(mese, colonna, oggi), dayId, oggi);
}

/** Dare lo stesso a piu' giorni. Vuota per quelli che non si cambiano o che sono gia' cosi'. */
export function daiAMolti(cal: Calendario, date: readonly string[], dayId: string | null, oggi: string): Modifiche {
  const fuori: Modifiche = {};
  for (const data of date) Object.assign(fuori, dai(cal, data, dayId, oggi));
  return fuori;
}

/**
 * Cosa hanno in comune questi giorni: l'allenamento che hanno tutti (null se sono
 * tutti di riposo), o undefined se non sono tutti uguali o non ce n'e' nessuno.
 */
export function valoreComune(cal: Calendario, date: readonly string[]): string | null | undefined {
  if (date.length === 0) return undefined;
  const primo = cal[date[0]] ?? null;
  return date.every(d => (cal[d] ?? null) === primo) ? primo : undefined;
}

/**
 * La bozza dopo una modifica in piu': per ogni data, quello che si e' deciso
 * rispetto al calendario salvato. Una data tornata com'era salvata esce dalla
 * bozza: cambiare idea e rimettere com'era non e' una modifica da salvare.
 */
export function aggiornaBozza(salvato: Calendario, bozza: Modifiche, nuove: Modifiche): Modifiche {
  const fuori: Modifiche = { ...bozza };
  for (const [data, dayId] of Object.entries(nuove)) {
    if ((salvato[data] ?? null) === dayId) delete fuori[data];
    else fuori[data] = dayId;
  }
  return fuori;
}

/** Il calendario dopo le modifiche. */
export function applica(cal: Calendario, modifiche: Modifiche): Calendario {
  const nuovo: Record<string, string> = { ...cal };
  for (const [data, dayId] of Object.entries(modifiche)) {
    if (dayId) nuovo[data] = dayId;
    else delete nuovo[data];
  }
  return nuovo;
}

/** Com'erano queste date prima: applicate, riportano il calendario com'era. */
export function indietro(cal: Calendario, modifiche: Modifiche): Modifiche {
  const prima: Modifiche = {};
  for (const data of Object.keys(modifiche)) prima[data] = cal[data] ?? null;
  return prima;
}

/** Solo date valide e allenamenti non vuoti: quello che arriva dal database non e' detto che sia in forma. */
export function normalizzaCalendario(raw: unknown): Calendario {
  if (!raw || typeof raw !== 'object') return {};
  const fuori: Record<string, string> = {};
  for (const [data, dayId] of Object.entries(raw as Record<string, unknown>)) {
    if (dataValida(data) && typeof dayId === 'string' && dayId) fuori[data] = dayId;
  }
  return fuori;
}

export type TipoGiorno = 'allenamento' | 'riposo';

export interface TipoDelGiorno {
  tipo: TipoGiorno;
  /** L'allenamento in programma, se c'e'. */
  dayId: string | null;
  /**
   * Perche': in programma, riposo, ci si e' allenati senza programma, o il mese
   * non ha allenamenti in calendario (e allora e' riposo).
   */
  motivo: 'in-programma' | 'riposo' | 'fuori-programma' | 'senza-calendario';
}

/**
 * Se il giorno e' di allenamento o di riposo, per dire alla dieta quale piano
 * seguire. Un mese senza allenamenti in calendario e' tutto di riposo, anche con
 * una seduta salvata: senza calendario conta solo quello. In un mese
 * pianificato, invece, una seduta salvata in un giorno di riposo lo fa diventare
 * di allenamento.
 */
export function tipoDelGiorno(cal: Calendario, data: string, fatti: ReadonlySet<string>): TipoDelGiorno | null {
  if (!dataValida(data)) return null;
  if (!pianificato(cal, meseDi(data))) return { tipo: 'riposo', dayId: null, motivo: 'senza-calendario' };
  const dayId = cal[data];
  if (dayId) return { tipo: 'allenamento', dayId, motivo: 'in-programma' };
  if (fatti.has(data)) return { tipo: 'allenamento', dayId: null, motivo: 'fuori-programma' };
  return { tipo: 'riposo', dayId: null, motivo: 'riposo' };
}

/** Il giorno dopo. */
export function domaniDi(data: string): string {
  return addDaysISO(data, 1);
}
