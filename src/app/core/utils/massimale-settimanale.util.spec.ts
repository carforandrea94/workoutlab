import { describe, expect, it } from 'vitest';
import { SedutaPerMassimale, coppieDellEsercizio, massimaliSettimanali } from './massimale-settimanale.util';

/** Oggi e' mercoledi' 9 dicembre 2026: la settimana in corso comincia lunedi' 7. */
const OGGI = '2026-12-09';

const serie = (load: string, reps: string, done = true) => ({ load, reps, done });
const seduta = (date: string, ...exercises: SedutaPerMassimale['exercises']): SedutaPerMassimale => ({ date, exercises });
const panca = (...sets: ReturnType<typeof serie>[]) => ({ name: 'Panca piana', sets });

describe('coppieDellEsercizio', () => {
  it('una coppia per ogni serie fatta, con numeri veri', () => {
    const r = coppieDellEsercizio({ sets: [serie('80', '6'), serie('62,5', '8')] }, false);
    expect(r.map(c => c.coppia)).toEqual([{ load: 80, reps: 6 }, { load: 62.5, reps: 8 }]);
    expect(r.every(c => !c.primoBlocco)).toBe(true);
  });

  it('un esercizio saltato (nessuna serie fatta) non da niente', () => {
    expect(coppieDellEsercizio({ sets: [serie('80', '6', false), serie('80', '6', false)] }, false)).toEqual([]);
  });

  it('una serie non fatta, in un esercizio fatto, resta fuori', () => {
    const r = coppieDellEsercizio({ sets: [serie('80', '6'), serie('90', '6', false)] }, false);
    expect(r.map(c => c.coppia.load)).toEqual([80]);
  });

  it('un riassunto non e\' un numero: "5+5+3" e "62,5-55" restano fuori', () => {
    expect(coppieDellEsercizio({ sets: [serie('62,5-55', '5+5+3')] }, false)).toEqual([]);
    expect(coppieDellEsercizio({ sets: [serie('60', '8 per lato')] }, false)).toEqual([]);
  });

  it('un cluster si legge dal primo blocco, non dal riassunto', () => {
    const r = coppieDellEsercizio({ sets: [{ load: '62,5-55', reps: '5+5+3', done: true, blocks: [
      { load: '62,5', reps: '5', done: true }, { load: '55', reps: '5', done: true }, { load: '55', reps: '3', done: true }
    ] }] }, true);
    expect(r).toEqual([{ coppia: { load: 62.5, reps: 5 }, primoBlocco: true }]);
  });

  it('un primo blocco non fatto porta i valori proposti: la serie non conta', () => {
    const r = coppieDellEsercizio({ sets: [
      { load: '62,5', reps: '5', done: true, blocks: [{ load: '62,5', reps: '5', done: false }, { load: '55', reps: '5', done: true }] },
      serie('40', '8', true)
    ] }, true);
    expect(r).toEqual([]);
  });

  it('su un esercizio a cluster una serie senza blocchi e\' di una seduta vecchia: non conta', () => {
    expect(coppieDellEsercizio({ sets: [serie('3', '5')] }, true)).toEqual([]);
    expect(coppieDellEsercizio({ sets: [serie('3', '5')] }, false).length).toBe(1);
  });
});

describe('massimaliSettimanali', () => {
  it('senza sedute, o senza l\'esercizio, niente', () => {
    expect(massimaliSettimanali([], 'Panca piana', false, OGGI)).toEqual([]);
    expect(massimaliSettimanali([seduta('2026-11-30', { name: 'Squat', sets: [serie('100', '5')] })], 'Panca piana', false, OGGI)).toEqual([]);
  });

  it('il massimale della settimana e\' la serie migliore fra tutti i giorni, non l\'ultima', () => {
    const sedute = [
      seduta('2026-11-30', panca(serie('100', '5'))),   // lunedi': 100 x 5 = 112,5
      seduta('2026-12-03', panca(serie('90', '8'))),    // giovedi': 90 x 8 = 111,7
      seduta('2026-12-05', panca(serie('60', '12')))    // sabato: 60 x 12 = 86,4
    ];
    const [s] = massimaliSettimanali(sedute, 'Panca piana', false, OGGI);
    expect(s.value).toBe(112.5);
    expect(s.from).toEqual({ load: 100, reps: 5 });
    expect(s.seduta.date).toBe('2026-11-30');
    expect(s.lunedi).toBe('2026-11-30');
    expect(s.settimana).toBe('30 nov – 6 dic');
  });

  it('se la serie migliore e\' di un altro giorno, la seduta e\' quella', () => {
    const sedute = [
      seduta('2026-11-30', panca(serie('100', '5'))),
      seduta('2026-12-03', panca(serie('105', '5')))
    ];
    const [s] = massimaliSettimanali(sedute, 'Panca piana', false, OGGI);
    expect(s.from).toEqual({ load: 105, reps: 5 });
    expect(s.seduta.date).toBe('2026-12-03');
  });

  it('un carico piu\' alto con meno ripetizioni vale piu\' di uno basso con tante, anche in un giorno diverso', () => {
    // 40 x 3 = 42,5; 36 x 6 = 42: la migliore e' la prima, anche se non e' dell'ultimo giorno.
    const sedute = [
      seduta('2026-12-01', panca(serie('40', '3'))),
      seduta('2026-12-04', panca(serie('36', '6')))
    ];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI)[0].value).toBe(42.5);
  });

  it('la settimana in corso non c\'e\': salvare oggi, o lunedi\', non sposta niente', () => {
    const sedute = [
      seduta('2026-11-30', panca(serie('100', '5'))),
      seduta('2026-12-07', panca(serie('120', '5'))),   // lunedi' di questa settimana
      seduta('2026-12-09', panca(serie('130', '5'))),   // oggi
      seduta('2026-12-12', panca(serie('140', '5')))    // futura
    ];
    const r = massimaliSettimanali(sedute, 'Panca piana', false, OGGI);
    expect(r.map(x => x.value)).toEqual([112.5]);
  });

  it('la domenica e\' ancora della settimana che finisce; il lunedi\' dopo il nuovo massimale c\'e\'', () => {
    const sedute = [seduta('2026-12-06', panca(serie('100', '5')))];   // domenica
    expect(massimaliSettimanali(sedute, 'Panca piana', false, '2026-12-06')).toEqual([]);   // ancora in corso
    expect(massimaliSettimanali(sedute, 'Panca piana', false, '2026-12-07')[0].value).toBe(112.5);   // lunedi'
  });

  it('dalla piu\' vecchia, qualunque sia l\'ordine in cui arrivano le sedute', () => {
    const sedute = [
      seduta('2026-12-02', panca(serie('100', '5'))),
      seduta('2026-11-18', panca(serie('90', '5'))),
      seduta('2026-11-25', panca(serie('95', '5')))
    ];
    const r = massimaliSettimanali(sedute, 'Panca piana', false, OGGI);
    expect(r.map(x => x.lunedi)).toEqual(['2026-11-16', '2026-11-23', '2026-11-30']);
    expect(r.map(x => x.value)).toEqual([101.5, 107, 112.5]);
  });

  it('una settimana senza l\'esercizio non c\'e\': il massimale resta quello della piu\' recente che lo ha', () => {
    const sedute = [
      seduta('2026-11-18', panca(serie('90', '5'))),
      seduta('2026-11-26', { name: 'Squat', sets: [serie('100', '5')] }),
      seduta('2026-12-03', { name: 'Squat', sets: [serie('100', '5')] })
    ];
    const r = massimaliSettimanali(sedute, 'Panca piana', false, OGGI);
    expect(r.map(x => x.lunedi)).toEqual(['2026-11-16']);
  });

  it('un esercizio saltato o senza serie fatte non da una settimana', () => {
    const sedute = [
      seduta('2026-11-18', panca(serie('90', '5'))),
      seduta('2026-11-26', panca(serie('100', '5', false)))
    ];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI).map(x => x.lunedi)).toEqual(['2026-11-16']);
  });

  it('oltre le ripetizioni che si stimano non c\'e\' una stima: la settimana non da niente', () => {
    const sedute = [
      seduta('2026-11-18', panca(serie('90', '5'))),
      seduta('2026-11-26', panca(serie('50', '20')))
    ];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI).map(x => x.lunedi)).toEqual(['2026-11-16']);
  });

  it('le serie lunghe di un giorno non tolgono quelle buone di un altro: la stima ignora solo le prime', () => {
    const sedute = [
      seduta('2026-12-01', panca(serie('100', '5'))),
      seduta('2026-12-03', panca(serie('50', '20')))
    ];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI)[0].from).toEqual({ load: 100, reps: 5 });
  });

  it('sedute senza una data vera si scartano', () => {
    const sedute = [seduta('', panca(serie('100', '5'))), seduta('ieri', panca(serie('100', '5')))];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI)).toEqual([]);
  });

  it('un cluster: il primo blocco, e la settimana dice che viene da li\'', () => {
    const cluster = { name: 'Panca piana', sets: [{ load: '62,5-55', reps: '5+5+3', done: true, blocks: [
      { load: '62,5', reps: '5', done: true }, { load: '55', reps: '5', done: true }
    ] }] };
    const [s] = massimaliSettimanali([seduta('2026-12-01', cluster)], 'Panca piana', true, OGGI);
    expect(s.primoBlocco).toBe(true);
    expect(s.from).toEqual({ load: 62.5, reps: 5 });
  });

  it('un esercizio a cluster ignora le serie senza blocchi di una seduta vecchia', () => {
    const sedute = [seduta('2026-12-01', panca(serie('3', '5')))];
    expect(massimaliSettimanali(sedute, 'Panca piana', true, OGGI)).toEqual([]);
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI).length).toBe(1);
  });

  it('il nome e\' quello esatto: "Panca" non e\' "Panca piana"', () => {
    const sedute = [seduta('2026-12-01', { name: 'Panca', sets: [serie('100', '5')] })];
    expect(massimaliSettimanali(sedute, 'Panca piana', false, OGGI)).toEqual([]);
    // E come in tutta la scheda, per intero e con le maiuscole: un esercizio rinominato e' un altro esercizio.
    const maiuscole = [seduta('2026-12-01', { name: 'panca piana', sets: [serie('100', '5')] })];
    expect(massimaliSettimanali(maiuscole, 'Panca piana', false, OGGI)).toEqual([]);
  });
});
