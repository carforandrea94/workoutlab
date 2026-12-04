import { ProgramLoad } from '../../models/workout.model';
import { RmRow, loadAtRepsPercent, repsAtPercent } from './load-estimate.util';
import { percentualeRm } from './percentuale-rm.util';
import { conSconto } from './fatica.util';
import { PASSO_PROGRESSIONE } from './progressione.util';
import { MASSIMO_SCONTO } from './pausa.util';

/**
 * Che peso mettere su una serie, e da dove viene il numero nella ruota.
 *
 * Prima la card dell'esercizio ne mostrava quattro insieme: quello nella
 * ruota (il peso dell'ultima volta, scritto "suggerito"), quello del menu dei
 * massimali, quello della percentuale del programma e, sotto, il massimale da
 * cui venivano. Nessuno diceva quale fosse nella ruota. Qui diventano una
 * scelta: le fonti possibili, ognuna col suo numero, e quella scelta va nella
 * ruota. Nella card resta una riga sola che dice da dove viene il numero.
 */

export type FonteCarico = 'ultima' | 'piu' | 'ripresa' | 'rm' | 'programma';

/** L'ultima seduta in cui l'esercizio c'era: la data, e serie per serie quello che si e' fatto. */
export interface UltimaVolta {
  /** "03/10". */
  data: string;
  /** Su un cluster `load` e' null (il peso e' dei blocchi) e i blocchi sono in `blocchi`. */
  serie: { load: string | null; reps: string | null; blocchi?: { load: string | null; reps: string | null }[] }[];
}

export interface OpzioneCarico {
  chiave: FonteCarico;
  titolo: string;
  dettaglio: string;
  /** Quando quel peso e il piano del giorno non vanno d'accordo, o la stima e' larga. */
  avviso: string | null;
  kg: number;
  /** La riga nella card quando nella ruota c'e' questo peso: "come il 03/10". */
  breve: string;
  /** Il peso come percentuale del massimale stimato; null senza massimale. */
  percento: number | null;
  /**
   * Quante ripetizioni escono a questo peso, con la formula del massimale. null
   * senza massimale o oltre il cento per cento: li' non c'e' un numero da dire.
   */
  ripAttese: number | null;
}

export interface DatiCarico {
  /** La serie, da 0. */
  serie: number;
  /** Su un cluster, il blocco (da 1): le fonti parlano di lui. */
  blocco?: number;
  ultima: UltimaVolta | null;
  /** Le ripetizioni nella ruota adesso (o quelle previste). */
  ripetizioni: number | null;
  rmRows: RmRow[] | null;
  programma: ProgramLoad | null;
  /** Le ripetizioni che il piano chiede oggi. */
  previste: number | null;
  /** Oltre queste ripetizioni la stima dal massimale si allarga. */
  soglia: number;
  /**
   * Su un cluster, dal secondo blocco in poi: le ripetizioni del PRIMO. In un
   * cluster il peso e' della serie e lo decide il primo blocco; i blocchi dopo
   * vengono a venti o trenta secondi di pausa, e il peso "per le loro
   * ripetizioni" sarebbe quello di una serie fresca: su un 8+6 il blocco da 6
   * chiedeva piu' peso di quello da 8.
   */
  primoBlocco?: number | null;
  /**
   * Di quanto (in percento) scendono i pesi stimati per l'ordine degli
   * esercizi (vedi fatica.util), e perche'. Assente o 0: nessuna correzione.
   */
  fatica?: { percento: number; motivo: string } | null;
  /**
   * L'ultima volta tutte le serie del piano sono arrivate alle loro
   * ripetizioni (vedi progressione.util): oggi si prova con un passo in piu'.
   * Non vale quando i pesi scendono per l'ordine o per la ripresa: li' il
   * passo in piu' e quello indietro si contraddirebbero.
   */
  piu?: boolean;
  /**
   * Di quanto (in percento) scendono i pesi perche' si riparte dopo una pausa
   * (vedi pausa.util). Assente o 0: nessuna pausa.
   */
  pausa?: number | null;
}

/** Un numero scritto come si scrive qui ("32,5") o null se non e' un peso. */
function peso(raw: string | null | undefined): number | null {
  const t = (raw ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = parseFloat(t);
  return isFinite(n) && n > 0 ? n : null;
}

/** I chili con la virgola: "2,5". */
const kgIt = (n: number) => String(n).replace('.', ',');

/** Ripetizioni intere e pulite; un "8+8" di un cluster non e' un numero di ripetizioni. */
function ripetizioni(raw: string | null | undefined): number | null {
  const t = (raw ?? '').trim();
  if (!/^\d+$/.test(t)) return null;
  const n = parseInt(t, 10);
  return n > 0 ? n : null;
}

/**
 * Le correzioni che abbassano i pesi stimati: l'ordine degli esercizi e la
 * ripresa dopo una pausa. Si sommano, fino a un tetto (vedi pausa.util).
 */
function correzioneDi(d: DatiCarico) {
  const fatica = d.fatica?.percento ?? 0;
  const pausa = d.pausa ?? 0;
  const sconto = Math.min(MASSIMO_SCONTO, fatica + pausa);
  const perche = fatica && pausa ? 'per ordine e ripresa' : fatica ? 'per l\'ordine' : 'per ripartire';
  return { fatica, pausa, sconto, perche };
}

/** Le ripetizioni per cui il foglio dice che peso usare, quelle con cui si lavora di solito. */
export const RIPETIZIONI_DEL_FOGLIO = [6, 8, 10, 12, 15] as const;

/** Il peso di lavoro per un numero di ripetizioni. */
export interface PesoPerRipetizioni {
  reps: number;
  kg: number;
  /** Il peso come percentuale del massimale. */
  percento: number | null;
  /** Sono le ripetizioni che il piano chiede oggi. */
  oggi: boolean;
}

export interface PesiPerRipetizioni {
  /** La percentuale di lavoro scelta in Impostazioni, valida per tutto il programma. */
  percent: number;
  /** "−5% per l'ordine": i pesi scendono, e il foglio lo dice come le altre fonti. null: nessuna correzione. */
  correzione: string | null;
  righe: PesoPerRipetizioni[];
}

/**
 * Che peso usare per restare alla percentuale di lavoro, a ripetizioni diverse.
 *
 * La percentuale e' quella del peso con cui si fanno al massimo quelle
 * ripetizioni, non del massimale a una: all'85%, per sei ripetizioni, e'
 * l'85% di quanto si solleverebbe al cedimento in sei. Cosi' il peso cala al
 * crescere delle ripetizioni (con un massimale di 29 kg: 21 per sei, 17 per
 * dodici) e lo sforzo resta lo stesso, con un margine di circa il 15%. La riga
 * "Dal programma" dice invece un peso solo, perche' e' l'85% del massimale a
 * una ripetizione.
 *
 * Gli sconti per l'ordine e per la ripresa valgono come per le altre stime.
 * Nulla senza massimale o senza una percentuale scelta, e dal secondo blocco di
 * un cluster: li' il peso e' quello del primo.
 */
export function pesiPerRipetizioni(d: DatiCarico): PesiPerRipetizioni | null {
  const massimale = d.rmRows?.find(r => r.reps === 1)?.load ?? null;
  const percent = d.programma?.percent ?? null;
  if (!massimale || !percent) return null;
  if (d.primoBlocco != null && (d.blocco ?? 1) > 1) return null;
  const { sconto, perche } = correzioneDi(d);
  const righe: PesoPerRipetizioni[] = [];
  for (const reps of RIPETIZIONI_DEL_FOGLIO) {
    const kg = conSconto(loadAtRepsPercent(massimale, reps, percent), sconto);
    if (kg > 0) righe.push({ reps, kg, percento: percentualeRm(kg, massimale), oggi: d.previste === reps });
  }
  if (!righe.length) return null;
  return { percent, correzione: sconto ? `−${sconto}% ${perche}` : null, righe };
}

/**
 * Le fonti di un peso per questa serie, nell'ordine in cui le si guarda: quello
 * che si e' fatto l'ultima volta (un fatto), il passo che ne viene (avanti se
 * sono uscite tutte le ripetizioni, indietro se si riparte da una pausa),
 * quello per le ripetizioni nella ruota (una stima), quello del programma (una
 * regola). Manca quella che non ha un numero.
 */
export function opzioniCarico(d: DatiCarico): OpzioneCarico[] {
  const out: OpzioneCarico[] = [];
  // Il massimale e' la riga "1 ripetizione" della tabella: il 100%.
  const massimale = d.rmRows?.find(r => r.reps === 1)?.load ?? null;
  /** Dove sta un peso rispetto al massimale: percentuale e ripetizioni che ne escono. */
  const lettura = (kg: number): Pick<OpzioneCarico, 'percento' | 'ripAttese'> => {
    const percento = percentualeRm(kg, massimale);
    const rip = massimale ? repsAtPercent(kg / massimale * 100) : 0;
    return { percento, ripAttese: rip > 0 ? rip : null };
  };
  /**
   * A questo peso escono meno ripetizioni di quelle che il piano chiede oggi: lo si dice, perche'
   * il numero nella ruota viene da un'altra seduta e il piano puo' essere cambiato. Non sui blocchi
   * di un cluster, dove le ripetizioni sono del blocco e il peso della serie.
   */
  const troppoPesante = (kg: number): string | null => {
    if (d.blocco !== undefined || d.previste === null) return null;
    const attese = lettura(kg).ripAttese;
    return attese !== null && d.previste - attese >= 1
      ? `Oggi il piano ne chiede ${d.previste}: a questo peso ne escono circa ${attese}.`
      : null;
  };
  const { fatica, pausa, sconto, perche } = correzioneDi(d);
  const conCorrezione = (testo: string) => (sconto ? `${testo}, −${sconto}% ${perche}` : testo);

  const fatta = d.ultima?.serie[d.serie];
  const kgUltima = peso(fatta?.load);
  if (d.ultima && kgUltima !== null) {
    const rip = ripetizioni(fatta?.reps);
    out.push({
      chiave: 'ultima',
      titolo: 'Come l\'ultima volta',
      dettaglio: `Serie ${d.serie + 1}` + (d.blocco ? `, blocco ${d.blocco},` : '') + ` del ${d.ultima.data}`
        + (rip ? `, ${rip} ${rip === 1 ? 'ripetizione' : 'ripetizioni'}` : ''),
      // E' un fatto, e resta com'era; ma se oggi si arriva piu' stanchi lo si dice.
      avviso: fatica ? `${d.fatica!.motivo}: con questo peso potrebbero uscirne meno.`
        : pausa ? 'Dopo una pausa: con questo peso potrebbero uscirne meno.'
        : troppoPesante(kgUltima),
      kg: kgUltima,
      breve: `come il ${d.ultima.data}`,
      ...lettura(kgUltima)
    });

    // Dall'ultima volta, un passo avanti o uno indietro: e' il peso che la
    // ruota propone (vedi la pagina dell'allenamento).
    if (pausa) {
      out.push({
        chiave: 'ripresa',
        titolo: 'Per ripartire',
        dettaglio: `Il peso del ${d.ultima.data} meno il ${pausa}%: si riprende il ritmo`,
        avviso: null,
        kg: conSconto(kgUltima, pausa),
        breve: `−${pausa}% sul ${d.ultima.data}`,
        ...lettura(conSconto(kgUltima, pausa))
      });
    } else if (d.piu && !fatica) {
      out.push({
        chiave: 'piu',
        titolo: 'Prova di più',
        dettaglio: `Il ${d.ultima.data} sono uscite tutte le ripetizioni: un passo in più`,
        // E' un passo voluto: se a quel peso escono meno ripetizioni del piano, lo si legge qui.
        avviso: troppoPesante(kgUltima + PASSO_PROGRESSIONE),
        kg: kgUltima + PASSO_PROGRESSIONE,
        breve: `+${kgIt(PASSO_PROGRESSIONE)} kg sul ${d.ultima.data}`,
        ...lettura(kgUltima + PASSO_PROGRESSIONE)
      });
    }
  }

  // Dal secondo blocco di un cluster il peso e' quello del primo.
  const comePrimo = d.primoBlocco != null && (d.blocco ?? 1) > 1;
  const n = comePrimo ? d.primoBlocco! : d.ripetizioni;
  const riga = n !== null ? d.rmRows?.find(r => r.reps === n) : undefined;
  if (n !== null && riga) {
    out.push({
      chiave: 'rm',
      titolo: comePrimo ? 'Come il primo blocco' : `Per ${n} ${n === 1 ? 'ripetizione' : 'ripetizioni'}`,
      dettaglio: conCorrezione(comePrimo
        ? `${riga.percent}% del massimale, per ${n} ${n === 1 ? 'ripetizione' : 'ripetizioni'}: in un cluster il peso è della serie`
        : `${riga.percent}% del massimale stimato`),
      avviso: n > d.soglia
        ? `Sopra le ${d.soglia} ripetizioni la stima si allarga: prendila come indicazione.`
        : null,
      kg: conSconto(riga.load, sconto),
      breve: conCorrezione(comePrimo ? 'come il primo blocco' : `${riga.percent}% del massimale`),
      ...lettura(conSconto(riga.load, sconto))
    });
  }

  const p = d.programma;
  if (p && p.load > 0) {
    // E' il prezzo di una percentuale sola per tutto il programma: l'80% e' un
    // peso da otto ripetizioni, e su un giorno da dieci le dieci non escono.
    // Sotto le due di scarto si tace: e' dentro l'errore della stima.
    const scarto = d.previste !== null && Math.abs(d.previste - p.reps) >= 2;
    out.push({
      chiave: 'programma',
      titolo: `Dal programma, ${p.percent}%`,
      dettaglio: conCorrezione(rispettoAllUltima(out.find(o => o.chiave === 'ultima')?.kg ?? null, conSconto(p.load, sconto))),
      avviso: scarto ? `Oggi il piano ne chiede ${d.previste}: a questo peso ne escono circa ${p.reps}.` : null,
      kg: conSconto(p.load, sconto),
      breve: conCorrezione(`programma ${p.percent}%`),
      ...lettura(conSconto(p.load, sconto))
    });
  }

  // "Come l'ultima volta" e "Per N ripetizioni" sono spesso lo stesso peso, scritto una volta con
  // la virgola (112,2) e una arrotondata al mezzo chilo (112): due risposte alla stessa domanda.
  // Si tiene la prima e si dice che vale anche per le ripetizioni di oggi. Non con uno sconto
  // (allora le due cose sono davvero diverse) ne' sui blocchi di un cluster.
  const ultima = out.find(o => o.chiave === 'ultima');
  const stima = out.find(o => o.chiave === 'rm');
  if (ultima && stima && !sconto && !comePrimo && Math.abs(stima.kg - ultima.kg) <= 0.5) {
    ultima.dettaglio += ` · è anche il peso per ${n}`;
    out.splice(out.indexOf(stima), 1);
  }

  return out;
}

/** Il peso del programma rispetto a quello dell'ultima volta: e' quello che fa dire "ma ho fatto di piu'". */
function rispettoAllUltima(kgUltima: number | null, kg: number): string {
  if (kgUltima === null) return 'La percentuale scelta per tutto il programma';
  const diff = kg - kgUltima;
  if (Math.abs(diff) < 0.5) return 'Come l\'ultima volta';
  return diff < 0 ? 'Più leggero dell\'ultima volta' : 'Più pesante dell\'ultima volta';
}

const uguali = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** L'opzione che corrisponde al peso nella ruota, o null se il peso l'hai scelto tu. La prima, se due coincidono. */
export function opzioneScelta(opzioni: readonly OpzioneCarico[], kg: number | null): OpzioneCarico | null {
  if (kg === null) return null;
  return opzioni.find(o => uguali(o.kg, kg)) ?? null;
}

/**
 * Da dove viene il numero nella ruota, detto in tre parole. Con la ruota
 * ancora sul suggerimento e' la fonte del suggerimento; quando l'hai girata e
 * il peso non e' di nessuna fonte, e' tuo. null quando non c'e' niente da dire.
 */
export function fonteDelCarico(opzioni: readonly OpzioneCarico[], scritto: string, suggerito: string): string | null {
  const kgScritto = peso(scritto);
  if (kgScritto !== null) return opzioneScelta(opzioni, kgScritto)?.breve ?? 'scelto da te';
  const kgSuggerito = peso(suggerito);
  if (kgSuggerito === null) return null;
  return opzioneScelta(opzioni, kgSuggerito)?.breve ?? null;
}

// ---- Il tasto in basso ----

/**
 * Cosa fa il tasto sotto il pollice, per la card che si sta guardando.
 *
 * - la serie aperta e' da fare: la si segna (o si chiude il blocco, se e' a cluster);
 * - la serie aperta e' gia' fatta (riaperta per correggerla): si torna a quella da fare;
 * - non ce n'e' piu' nessuna da fare: si va avanti.
 */
export type AzioneInBasso =
  | { tipo: 'fatta'; serie: number; totale: number }
  | { tipo: 'blocco'; etichetta: string; chiudibile: boolean }
  | { tipo: 'torna'; serie: number }
  | { tipo: 'avanti'; chiusura: boolean };

export interface DatiAzione {
  righe: readonly { done: boolean }[];
  attiva: number | null;
  /** Sulla serie aperta, se e' a cluster: cosa dice il tasto e se la serie si puo' chiudere prima. */
  cluster: { etichetta: string; chiudibile: boolean } | null;
  /** L'esercizio e' l'ultimo: dopo c'e' la chiusura dell'allenamento. */
  ultimo: boolean;
}

export function azioneInBasso(d: DatiAzione): AzioneInBasso {
  const aperta = d.attiva !== null ? d.righe[d.attiva] : undefined;
  if (aperta && !aperta.done) {
    return d.cluster
      ? { tipo: 'blocco', etichetta: d.cluster.etichetta, chiudibile: d.cluster.chiudibile }
      : { tipo: 'fatta', serie: d.attiva! + 1, totale: d.righe.length };
  }
  const daFare = d.righe.findIndex(r => !r.done);
  if (daFare >= 0) return { tipo: 'torna', serie: daFare + 1 };
  return { tipo: 'avanti', chiusura: d.ultimo };
}
