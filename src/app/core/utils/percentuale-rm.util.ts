import { numeroSevero } from './load-estimate.util';
import { SerieRow } from './extra-sets.util';

/**
 * La percentuale del massimale sulla card dell'esercizio, che segue le serie.
 *
 * Il massimale e' quello dell'esercizio, fermo per tutta la settimana (vedi
 * massimale-settimanale.util): dice dov'eri alla fine dell'ultima settimana
 * chiusa in cui l'hai fatto. Durante l'allenamento non si sposta, ne' salvando
 * ne' spuntando le serie: a cambiare e' il peso della serie in corso, e con lui
 * la percentuale. Una serie sopra il 100% e' proprio quello che si vuole vedere.
 *
 * La percentuale e' quella del foglio: il peso diviso il massimale.
 */

/** Il peso della serie come numero: quello scritto, o quello suggerito; su un cluster, del primo blocco. */
export function pesoDellaSerie(row: SerieRow): number | null {
  const dove = row.blocks?.length ? row.blocks[0] : row;
  return numeroSevero(dove.load || dove.loadPlaceholder);
}

/** Il peso come percentuale del massimale, all'unita'. null senza un peso vero o senza massimale. */
export function percentualeRm(kg: number | null, massimale: number | null | undefined): number | null {
  if (kg === null || !massimale || massimale <= 0) return null;
  return Math.round(kg / massimale * 100);
}

/**
 * La serie che la card racconta: quella aperta, o la prima ancora da fare, o
 * (finite tutte) l'ultima. Cosi' la percentuale segue chi si allena: spuntata
 * una serie passa alla successiva.
 */
export function rigaInFuoco(rows: readonly SerieRow[], aperta: number | null): number {
  if (!rows.length) return -1;
  if (aperta !== null && aperta >= 0 && aperta < rows.length) return aperta;
  const daFare = rows.findIndex(r => !r.done);
  return daFare >= 0 ? daFare : rows.length - 1;
}
