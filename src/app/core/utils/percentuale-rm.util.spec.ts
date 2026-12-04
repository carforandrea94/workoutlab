import { describe, expect, it } from 'vitest';
import { BlockRow, SerieRow } from './extra-sets.util';
import { massimaleDiOggi, percentualeDellaSerie, percentualeRm, pesoDellaSerie, rigaInFuoco, serieFatteOggi } from './percentuale-rm.util';

const riga = (o: Partial<SerieRow> = {}): SerieRow => ({
  reps: '', load: '', done: false, ripPlaceholder: '', loadPlaceholder: '', extra: false, ...o
});
const blocco = (o: Partial<BlockRow> = {}): BlockRow => ({
  reps: '', load: '', ripPlaceholder: '', loadPlaceholder: '', done: false, ...o
});
/** Una serie fatta: peso e ripetizioni scritti, come dopo la spunta. */
const fatta = (load: string, reps: string) => riga({ load, reps, done: true });

describe('serieFatteOggi', () => {
  it('prende solo le serie fatte, con il peso e le ripetizioni scritti', () => {
    const rows = [fatta('114,7', '5'), riga({ load: '114,7', reps: '5' }), riga({ loadPlaceholder: '114,7', ripPlaceholder: '5' })];
    expect(serieFatteOggi(rows)).toEqual([{ load: 114.7, reps: 5 }]);
  });

  it('con un campo vuoto ripiega sul suggerimento, come la riga chiusa', () => {
    expect(serieFatteOggi([riga({ done: true, loadPlaceholder: '80', ripPlaceholder: '8' })])).toEqual([{ load: 80, reps: 8 }]);
  });

  it('scarta le serie senza un numero vero: un riassunto di cluster o un peso scritto a parole non e\' una misura', () => {
    const rows = [fatta('62,5-55', '5'), fatta('80', '8+8'), fatta('otto', '5'), fatta('80', '0'), fatta('', '5')];
    expect(serieFatteOggi(rows)).toEqual([]);
  });

  it('su un cluster conta il primo blocco fatto della serie, non i seguenti', () => {
    const r = riga({ done: true, blocks: [blocco({ load: '60', reps: '8', done: true }), blocco({ load: '55', reps: '6', done: true })] });
    expect(serieFatteOggi([r])).toEqual([{ load: 60, reps: 8 }]);
  });

  it('su un cluster un blocco non fatto non conta, e se nessuno e\' fatto la serie non c\'e\'', () => {
    const r = riga({ blocks: [blocco({ load: '60', reps: '8' }), blocco({ load: '60', reps: '8' })] });
    expect(serieFatteOggi([r])).toEqual([]);
  });
});

describe('massimaleDiOggi', () => {
  it('senza ultima volta e senza serie fatte non c\'e\' niente da dire', () => {
    expect(massimaleDiOggi(null, [riga()])).toBeNull();
    expect(massimaleDiOggi(undefined, [])).toBeNull();
    expect(massimaleDiOggi(0, [])).toBeNull();
  });

  it('prima di fare niente vale quello dell\'ultima volta', () => {
    expect(massimaleDiOggi(126, [riga(), riga()])).toEqual({ value: 126, daOggi: null });
  });

  it('una serie che lo supera lo alza, e dice da quale serie viene', () => {
    // 114,7 x 5: 114,7 * 36 / 32 = 129,04 -> 129
    expect(massimaleDiOggi(126, [fatta('114,7', '5')])).toEqual({ value: 129, daOggi: { load: 114.7, reps: 5 } });
  });

  it('una serie piu\' leggera non lo abbassa mai', () => {
    // 100 x 5 = 112,5: sotto i 126 dell'ultima volta
    expect(massimaleDiOggi(126, [fatta('100', '5')])).toEqual({ value: 126, daOggi: null });
  });

  it('a parita\' resta quello dell\'ultima volta: non c\'e\' niente di nuovo da raccontare', () => {
    // 112,2 x 5 = 126,23 -> 126, come prima
    expect(massimaleDiOggi(126, [fatta('112,2', '5')])).toEqual({ value: 126, daOggi: null });
  });

  it('conta la serie migliore, non l\'ultima ne\' la piu\' pesante', () => {
    // 90 x 10 = 120; 100 x 3 = 105,9; 110 x 5 = 123,75 -> 124 (mezzo chilo)
    const m = massimaleDiOggi(100, [fatta('90', '10'), fatta('100', '3'), fatta('110', '5')])!;
    expect(m.value).toBe(124);
    expect(m.daOggi).toEqual({ load: 110, reps: 5 });
  });

  it('senza ultima volta il primo massimale nasce dalla prima serie fatta', () => {
    expect(massimaleDiOggi(null, [fatta('80', '5')])).toEqual({ value: 90, daOggi: { load: 80, reps: 5 } });
  });

  it('una serie oltre le ripetizioni attendibili non stima niente', () => {
    expect(massimaleDiOggi(null, [fatta('40', '20')])).toBeNull();
    expect(massimaleDiOggi(126, [fatta('40', '20')])).toEqual({ value: 126, daOggi: null });
  });

  it('una serie segnata come non fatta non entra', () => {
    expect(massimaleDiOggi(126, [riga({ load: '130', reps: '5' })])).toEqual({ value: 126, daOggi: null });
  });
});

describe('percentualeRm', () => {
  it('il peso diviso il massimale, all\'unita\'', () => {
    expect(percentualeRm(114.7, 126)).toBe(91);
    expect(percentualeRm(112.2, 126)).toBe(89);
    expect(percentualeRm(107, 126)).toBe(85);
    expect(percentualeRm(126, 126)).toBe(100);
  });

  it('sopra il massimale supera il cento: lo dice com\'e\'', () => {
    expect(percentualeRm(130, 126)).toBe(103);
  });

  it('senza un peso vero o senza massimale non c\'e\'', () => {
    expect(percentualeRm(null, 126)).toBeNull();
    expect(percentualeRm(100, null)).toBeNull();
    expect(percentualeRm(100, undefined)).toBeNull();
    expect(percentualeRm(100, 0)).toBeNull();
  });
});

describe('pesoDellaSerie', () => {
  it('quello scritto, e se manca quello suggerito', () => {
    expect(pesoDellaSerie(riga({ load: '112,2', loadPlaceholder: '110' }))).toBe(112.2);
    expect(pesoDellaSerie(riga({ loadPlaceholder: '114,7' }))).toBe(114.7);
  });

  it('senza peso, o con un riassunto al posto del peso, non c\'e\'', () => {
    expect(pesoDellaSerie(riga())).toBeNull();
    expect(pesoDellaSerie(riga({ load: '62,5-55' }))).toBeNull();
  });

  it('su un cluster e\' il peso del primo blocco, non il riassunto della serie', () => {
    const r = riga({ load: '62,5-55', blocks: [blocco({ loadPlaceholder: '62,5' }), blocco({ loadPlaceholder: '55' })] });
    expect(pesoDellaSerie(r)).toBe(62.5);
  });
});

describe('rigaInFuoco', () => {
  const tre = [fatta('100', '5'), riga(), riga()];

  it('la serie aperta, se ce n\'e\' una', () => {
    expect(rigaInFuoco(tre, 2)).toBe(2);
    expect(rigaInFuoco(tre, 0)).toBe(0);
  });

  it('nessuna aperta: la prima ancora da fare, e spuntata una passa alla successiva', () => {
    expect(rigaInFuoco(tre, null)).toBe(1);
    expect(rigaInFuoco([fatta('100', '5'), fatta('100', '5'), riga()], null)).toBe(2);
  });

  it('finite tutte resta l\'ultima', () => {
    expect(rigaInFuoco([fatta('100', '5'), fatta('100', '5')], null)).toBe(1);
  });

  it('una riga aperta che non esiste (serie tolta) non rompe niente', () => {
    expect(rigaInFuoco(tre, 9)).toBe(1);
    expect(rigaInFuoco(tre, -1)).toBe(1);
  });

  it('senza serie non c\'e\' niente in fuoco', () => {
    expect(rigaInFuoco([], null)).toBe(-1);
  });
});

/**
 * Il caso di Alzate laterali: massimale 29 kg, programma all'85% = 24,5 kg. Spuntare la serie a
 * 24,5 kg portava il massimale a 35,5 e la percentuale della serie da 84% a 69%.
 */
describe('percentualeDellaSerie', () => {
  const aperta = (load: string) => riga({ loadPlaceholder: load, ripPlaceholder: '12' });

  it('la serie col peso del programma resta all\'84% anche dopo averla fatta a 12 ripetizioni', () => {
    // Prima di spuntare: 24,5 su 29.
    expect(percentualeDellaSerie([aperta('24,5')], 0, 29)).toBe(84);
    // Dopo: la serie stima un massimale di 35,5, ma lei si legge su quello di prima.
    expect(massimaleDiOggi(29, [fatta('24,5', '12')])!.value).toBe(35.5);
    expect(percentualeDellaSerie([fatta('24,5', '12')], 0, 29)).toBe(84);
  });

  it('a 7, 8, 10 o 12 ripetizioni il risultato e\' lo stesso: dipende dal peso, non da quante ne escono', () => {
    for (const reps of ['7', '8', '10', '12']) expect(percentualeDellaSerie([fatta('24,5', reps)], 0, 29), reps).toBe(84);
  });

  it('le serie di prima non scendono quando una dopo alza ancora il massimale', () => {
    // 20 x 12 alza da 17,5 a 29; 24,5 x 12 lo porta a 35,5.
    const rows = [fatta('20', '12'), fatta('24,5', '12')];
    expect(percentualeDellaSerie(rows, 0, 17.5)).toBe(69);
    expect(percentualeDellaSerie(rows, 1, 17.5)).toBe(84);
    // Prima della seconda serie la prima valeva 69, e dopo anche.
    expect(percentualeDellaSerie([rows[0], aperta('24,5')], 0, 17.5)).toBe(69);
  });

  it('una serie sopra il massimale di prima si legge sul nuovo, che la include: mai sopra il cento', () => {
    // 20 kg su un massimale di 17,5: il vecchio era sbagliato. 20 x 12 stima 29: 69%.
    expect(percentualeDellaSerie([fatta('20', '12')], 0, 17.5)).toBe(69);
    // 30 x 5 su 29: stima 33,75 (34 al mezzo chilo), la serie e' l'88% del nuovo.
    expect(percentualeDellaSerie([fatta('30', '5')], 0, 29)).toBe(88);
  });

  it('senza nessun massimale prima, la prima serie si legge su quello che stima', () => {
    expect(percentualeDellaSerie([fatta('20', '12')], 0, null)).toBe(69);
    expect(percentualeDellaSerie([fatta('20', '12')], 0, undefined)).toBe(69);
  });

  it('una serie al peso del massimale di prima resta al cento per cento', () => {
    expect(percentualeDellaSerie([fatta('29', '12')], 0, 29)).toBe(100);
  });

  it('una serie pesante ma con troppe ripetizioni per stimare (20) non alza niente: si legge su quello di prima', () => {
    expect(percentualeDellaSerie([fatta('30', '20')], 0, 29)).toBe(103);
  });

  it('una serie non fatta si legge sul massimale di adesso, con le serie fatte dopo di lei', () => {
    const rows = [aperta('20'), riga(), fatta('20', '12')];
    expect(percentualeDellaSerie(rows, 0, 17.5)).toBe(69);
    // Senza serie fatte, quello dell'ultima volta.
    expect(percentualeDellaSerie([aperta('20')], 0, 17.5)).toBe(114);
  });

  it('la serie fatta usa il peso scritto, o quello suggerito se il campo e\' vuoto', () => {
    expect(percentualeDellaSerie([riga({ done: true, loadPlaceholder: '24,5', ripPlaceholder: '12' })], 0, 29)).toBe(84);
  });

  it('su un cluster conta il primo blocco: da fare si legge sul massimale di adesso, fatto resta com\'era', () => {
    const daFare = riga({ blocks: [blocco({ loadPlaceholder: '62,5', ripPlaceholder: '8' }), blocco({ loadPlaceholder: '55', ripPlaceholder: '8' })] });
    expect(percentualeDellaSerie([daFare], 0, 100)).toBe(63);
    // Fatto il primo blocco a 62,5 x 8 (stima 77,6 < 100): resta 63. Il secondo blocco non conta.
    const fatto = riga({ blocks: [blocco({ load: '62,5', reps: '8', done: true }), blocco({ load: '55', reps: '8', done: false })] });
    expect(percentualeDellaSerie([fatto], 0, 100)).toBe(63);
    // Su un massimale piu' basso che il blocco supera (60), si legge sul nuovo: 62,5 x 8 stima 77,6 (77,5) e il blocco e' l'81%.
    expect(percentualeDellaSerie([fatto], 0, 60)).toBe(81);
    // Sotto il peso del blocco ma sopra il massimale di prima (70 > 62,5): resta su quello di prima, 89%.
    expect(percentualeDellaSerie([fatto], 0, 70)).toBe(89);
  });

  it('una serie senza peso, una che non c\'e\' o senza massimale: nessun numero', () => {
    expect(percentualeDellaSerie([riga({ ripPlaceholder: '10' })], 0, 29)).toBeNull();
    expect(percentualeDellaSerie([aperta('20')], 3, 29)).toBeNull();
    expect(percentualeDellaSerie([], 0, 29)).toBeNull();
    expect(percentualeDellaSerie([aperta('20')], 0, null)).toBeNull();
  });
});
