import { describe, expect, it } from 'vitest';
import { PUNTI_STORIA, SETTIMANE_STORIA, storiaDelMassimale, testiPunto, testiStoria } from './storia-massimale.util';

describe('storia del massimale', () => {
  const settimana = (lunedi: string, value: number) => ({ lunedi, value });

  it('un punto per settimana chiusa, dal lunedi\' e col massimale di quella settimana', () => {
    const storia = storiaDelMassimale([settimana('2026-09-14', 70), settimana('2026-09-21', 72.5)]);
    expect(storia).toEqual([{ date: '2026-09-14', value: 70 }, { date: '2026-09-21', value: 72.5 }]);
  });

  it('solo le ultime dieci, dalla piu\' vecchia', () => {
    expect(SETTIMANE_STORIA).toBe(10);
    const settimane = Array.from({ length: 12 }, (_, i) => settimana(`2026-08-${String(i + 1).padStart(2, '0')}`, 50 + i));
    const storia = storiaDelMassimale(settimane);
    expect(storia.length).toBe(10);
    expect(storia[0].date).toBe('2026-08-03');
    expect(storia[9].date).toBe('2026-08-12');
  });

  it('una settimana senza una data vera, o senza un numero, non e\' un punto', () => {
    const storia = storiaDelMassimale([
      settimana('2026-09-14', 70), settimana('', 80), settimana('settembre', 80), settimana('2026-09-21', NaN), settimana('2026-09-28', 75)
    ]);
    expect(storia.map(p => p.date)).toEqual(['2026-09-14', '2026-09-28']);
  });

  it('senza settimane non c\'e\' niente', () => {
    expect(storiaDelMassimale([])).toEqual([]);
  });
});

describe('le scritte della storia', () => {
  it('sotto i tre punti non c\'e\' linea', () => {
    expect(PUNTI_STORIA).toBe(3);
    expect(testiStoria([{ date: '2026-09-19', value: 80 }, { date: '2026-09-26', value: 82 }])).toBeNull();
  });

  it('quante settimane, quanto e\' cambiato dalla prima e, per lo screen reader, da dove a dove', () => {
    expect(testiStoria([{ date: '2026-08-24', value: 24.5 }, { date: '2026-09-20', value: 26.8 }, { date: '2026-10-26', value: 29.9 }])).toEqual({
      quante: 'Nelle ultime 3 settimane',
      cambio: '+5,4 kg dal 24 ago',
      descrizione: 'Massimale stimato nelle ultime 3 settimane: da 24,5 kg la settimana del 24 agosto 2026 a 29,9 kg la settimana del 26 ottobre 2026'
    });
  });

  it('in discesa col segno meno, ferma "uguale", e l\'anno quando le settimane lo attraversano', () => {
    expect(testiStoria([{ date: '2026-09-01', value: 90 }, { date: '2026-09-08', value: 88 }, { date: '2026-09-15', value: 87.5 }])!.cambio).toBe('-2,5 kg dal 1 set');
    expect(testiStoria([{ date: '2026-12-20', value: 90 }, { date: '2027-01-03', value: 92 }, { date: '2027-01-10', value: 90 }])!.cambio).toBe('uguale al 20 dic 2026');
  });
});

describe('le scritte di una settimana sola', () => {
  const STORIA = [
    { date: '2026-08-24', value: 24.5 }, { date: '2026-09-07', value: 25.5 },
    { date: '2026-10-05', value: 24.5 }, { date: '2026-10-26', value: 29.9 }
  ];

  it('la settimana (dal lunedi\') e il massimale, e quanto e\' cambiato dalla prima', () => {
    expect(testiPunto(STORIA, 1)).toEqual({ quando: 'Settimana del 7 set · 25,5 kg', cambio: '+1 kg dal 24 ago', voce: 'Settimana del 7 settembre 2026: 25,5 kg' });
    expect(testiPunto(STORIA, 3)).toEqual({ quando: 'Settimana del 26 ott · 29,9 kg', cambio: '+5,4 kg dal 24 ago', voce: 'Settimana del 26 ottobre 2026: 29,9 kg' });
  });

  it('la prima settimana non si confronta con se stessa', () => {
    expect(testiPunto(STORIA, 0)!.cambio).toBe('prima settimana');
  });

  it('se e\' tornato dov\'era dice "uguale", non "0 kg"', () => {
    expect(testiPunto(STORIA, 2)!.cambio).toBe('uguale al 24 ago');
  });

  it('se le settimane stanno in anni diversi le date hanno l\'anno', () => {
    const t = testiPunto([{ date: '2025-12-20', value: 20 }, { date: '2026-01-10', value: 21 }], 1)!;
    expect(t.quando).toContain('2026');
    expect(t.cambio).toContain('2025');
  });

  it('un posto che non c\'e\' non da niente', () => {
    expect(testiPunto(STORIA, 9)).toBeNull();
    expect(testiPunto(STORIA, -1)).toBeNull();
    expect(testiPunto([], 0)).toBeNull();
  });
});
