import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DietDataService } from './diet-data.service';

/**
 * Nell'ON/OFF il protocollo dice quale piano vale per l'allenamento e quale per
 * il riposo; la ciclica non sceglie in base all'allenamento.
 */
describe('DietDataService — il piano per tipo di giorno', () => {
  const piani = [
    { id: 'on', name: 'Giorno ON', meals: [] },
    { id: 'off', name: 'Giorno OFF', meals: [] },
    { id: 'rif', name: 'Rifeed', meals: [] }
  ];
  const onoff = { tipo: 'onoff' as const, inizio: null };

  function servizio() {
    TestBed.configureTestingModule({});
    return TestBed.inject(DietDataService);
  }

  it('senza scelte i piani si leggono dal nome', () => {
    const d = servizio();
    d.applyDiet(piani, onoff);
    expect(d.pianoPer('allenamento')?.id).toBe('on');
    expect(d.pianoPer('riposo')?.id).toBe('off');
  });

  it('le scelte dell\'utente valgono piu\' dei nomi', () => {
    const d = servizio();
    d.applyDiet(piani, onoff, { allenamento: 'rif', riposo: 'on' });
    expect(d.pianoPer('allenamento')?.name).toBe('Rifeed');
    expect(d.pianoPer('riposo')?.name).toBe('Giorno ON');
  });

  it('"nessuno" resta nessuno', () => {
    const d = servizio();
    d.applyDiet(piani, onoff, { riposo: null });
    expect(d.pianoPer('riposo')).toBeNull();
    expect(d.pianoPer('allenamento')?.id).toBe('on');
  });

  it('con la dieta ciclica non c\'e\' un piano per l\'allenamento', () => {
    const d = servizio();
    d.applyDiet(piani, { tipo: 'ciclica', inizio: '2026-12-01' }, { allenamento: 'on' });
    expect(d.pianoPer('allenamento')).toBeNull();
    expect(d.pianoPer('riposo')).toBeNull();
  });

  it('senza piani non c\'e\' niente da consigliare', () => {
    const d = servizio();
    d.applyDiet([], onoff);
    expect(d.pianoPer('allenamento')).toBeNull();
  });

  it('cambiando protocollo le scelte di prima non restano', () => {
    const d = servizio();
    d.applyDiet(piani, onoff, { allenamento: 'rif' });
    d.applyDiet(piani, onoff);
    expect(d.pianoPer('allenamento')?.id).toBe('on');
    expect(d.scelte()).toEqual({});
  });
});
