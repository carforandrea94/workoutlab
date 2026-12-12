import { describe, expect, it } from 'vitest';
import { BlockRow, SerieRow } from './extra-sets.util';
import { percentualeRm, pesoDellaSerie, rigaInFuoco } from './percentuale-rm.util';

const riga = (o: Partial<SerieRow> = {}): SerieRow => ({
  reps: '', load: '', done: false, ripPlaceholder: '', loadPlaceholder: '', extra: false, ...o
});
const blocco = (o: Partial<BlockRow> = {}): BlockRow => ({
  reps: '', load: '', ripPlaceholder: '', loadPlaceholder: '', done: false, ...o
});
/** Una serie fatta: peso e ripetizioni scritti, come dopo la spunta. */
const fatta = (load: string, reps: string) => riga({ load, reps, done: true });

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
