import { describe, expect, it, vi } from 'vitest';
import { LetturaCondivisa } from './lettura-condivisa';

/** Una lettura che si conclude quando lo decide il test. */
function lenta<E>() {
  const prese: { risolvi: (v: E[]) => void; rifiuta: (e: unknown) => void }[] = [];
  const leggi = vi.fn(() => new Promise<E[]>((risolvi, rifiuta) => { prese.push({ risolvi, rifiuta }); }));
  return { leggi, prese };
}

describe('LetturaCondivisa', () => {
  it('chi chiede mentre una lettura e\' in corso aspetta quella: la raccolta si legge una volta sola', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    const a = l.esegui();
    const b = l.esegui();
    const c = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(1);
    prese[0].risolvi([1, 2, 3]);
    expect(await a).toEqual([1, 2, 3]);
    expect(await b).toEqual([1, 2, 3]);
    expect(await c).toEqual([1, 2, 3]);
  });

  it('finita la lettura la volta dopo si rilegge: non e\' una cache', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    const a = l.esegui();
    prese[0].risolvi([1]);
    await a;
    const b = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(2);
    prese[1].risolvi([1, 2]);
    expect(await b).toEqual([1, 2]);
  });

  it('a ognuno tocca una copia: ordinare o rovesciare sul posto non cambia quello che legge un altro', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    const a = l.esegui();
    const b = l.esegui();
    prese[0].risolvi([3, 1, 2]);
    const ra = await a;
    const rb = await b;
    ra.sort();
    ra.push(99);
    expect(rb).toEqual([3, 1, 2]);
    expect(ra).not.toBe(rb);
  });

  it('se la lettura fallisce falliscono tutti quelli che aspettavano, e la volta dopo si riprova', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    const a = l.esegui().catch((e: Error) => e.message);
    const b = l.esegui().catch((e: Error) => e.message);
    prese[0].rifiuta(new Error('rete'));
    expect(await a).toBe('rete');
    expect(await b).toBe('rete');
    const c = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(2);
    prese[1].risolvi([7]);
    expect(await c).toEqual([7]);
  });

  it('una scrittura rende vecchia la lettura in volo: chi chiede dopo ne avvia una nuova', async () => {
    const { leggi, prese } = lenta<string>();
    const l = new LetturaCondivisa(leggi);
    const prima = l.esegui();
    let scritto = false;
    const s = l.scrivendo(async () => { scritto = true; });
    const dopo = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(2);
    prese[0].risolvi(['vecchio']);
    prese[1].risolvi(['nuovo']);
    await s;
    expect(scritto).toBe(true);
    expect(await prima).toEqual(['vecchio']);
    expect(await dopo).toEqual(['nuovo']);
  });

  it('una lettura partita a scrittura in corso non viene condivisa con chi chiede dopo che e\' finita', async () => {
    const { leggi, prese } = lenta<string>();
    const l = new LetturaCondivisa(leggi);
    let finisci!: () => void;
    const s = l.scrivendo(() => new Promise<void>(r => { finisci = r; }));
    const durante = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(1);
    finisci();
    await s;
    const dopo = l.esegui();
    // La lettura di prima non puo' aver visto la scrittura: dopo ne serve una nuova.
    expect(leggi).toHaveBeenCalledTimes(2);
    prese[0].risolvi(['a']);
    prese[1].risolvi(['b']);
    expect(await durante).toEqual(['a']);
    expect(await dopo).toEqual(['b']);
  });

  it('la scrittura che fallisce rilancia l\'errore e invalida lo stesso', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    l.esegui();
    await expect(l.scrivendo(async () => { throw new Error('negato'); })).rejects.toThrow('negato');
    l.esegui();
    expect(leggi).toHaveBeenCalledTimes(2);
    prese.forEach(p => p.risolvi([]));
  });

  it('la lettura vecchia, finendo, non azzera quella nuova', async () => {
    const { leggi, prese } = lenta<number>();
    const l = new LetturaCondivisa(leggi);
    const vecchia = l.esegui();
    l.invalida();
    const nuova = l.esegui();
    prese[0].risolvi([1]);
    await vecchia;
    // La nuova e' ancora in volo: chi la chiede ora non ne avvia un'altra.
    const terza = l.esegui();
    expect(leggi).toHaveBeenCalledTimes(2);
    prese[1].risolvi([2]);
    expect(await nuova).toEqual([2]);
    expect(await terza).toEqual([2]);
  });
});
