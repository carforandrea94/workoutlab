import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AppStateService } from './app-state.service';
import { CalendarioService } from './calendario.service';

/**
 * Il calendario si cambia un po' alla volta: ogni modifica si vede subito e si
 * scrive subito, e se la scrittura fallisce il calendario torna com'era.
 */
describe('CalendarioService', () => {
  let stato: { calendario: Record<string, string> | null };
  let patchFields: ReturnType<typeof vi.fn>;
  let load: ReturnType<typeof vi.fn>;

  function servizio(): CalendarioService {
    TestBed.configureTestingModule({
      providers: [{ provide: AppStateService, useValue: { load, patchFields } }]
    });
    return TestBed.inject(CalendarioService);
  }

  beforeEach(() => {
    stato = { calendario: { '2026-12-21': 'day0', '2026-12-22': 'day1' } };
    load = vi.fn(async () => stato);
    patchFields = vi.fn(async () => undefined);
  });

  describe('la lettura', () => {
    it('legge il calendario dallo stato, una volta sola', async () => {
      const s = servizio();
      await s.carica();
      await s.carica();
      expect(s.piano()).toEqual({ '2026-12-21': 'day0', '2026-12-22': 'day1' });
      expect(s.caricato()).toBe(true);
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('chiamate insieme condividono la stessa lettura', async () => {
      const s = servizio();
      await Promise.all([s.carica(), s.carica(), s.carica()]);
      expect(load).toHaveBeenCalledTimes(1);
    });

    it('senza niente di salvato il calendario e\' vuoto', async () => {
      stato.calendario = null;
      const s = servizio();
      await s.carica();
      expect(s.piano()).toEqual({});
      expect(s.caricato()).toBe(true);
    });

    it('i dati che non hanno la forma giusta non entrano', async () => {
      stato.calendario = { '2026-12-21': 'day0', 'boh': 'day1', '2026-12-22': '' } as any;
      const s = servizio();
      await s.carica();
      expect(s.piano()).toEqual({ '2026-12-21': 'day0' });
    });

    it('se la lettura fallisce non si rompe niente e si puo\' riprovare', async () => {
      const errore = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      load.mockRejectedValueOnce(new Error('offline'));
      const s = servizio();
      await s.carica();
      expect(s.caricato()).toBe(false);
      expect(s.piano()).toEqual({});
      await s.carica();
      expect(s.caricato()).toBe(true);
      expect(s.piano()['2026-12-21']).toBe('day0');
      errore.mockRestore();
    });

    it('una modifica fatta mentre si legge vale piu\' della lettura', async () => {
      let rispondi!: (v: unknown) => void;
      load.mockImplementationOnce(() => new Promise(r => { rispondi = r; }));
      const s = servizio();
      const lettura = s.carica();
      await s.modifica({ '2026-12-22': 'day3' }, 'Mar 22');
      rispondi(stato);
      await lettura;
      expect(s.piano()['2026-12-22']).toBe('day3');
      expect(s.piano()['2026-12-21']).toBe('day0');
    });
  });

  describe('modificare', () => {
    it('si vede subito, prima ancora che la scrittura finisca', async () => {
      let finisci!: () => void;
      patchFields.mockImplementationOnce(() => new Promise<void>(r => { finisci = r; }));
      const s = servizio();
      await s.carica();
      const fatto = s.modifica({ '2026-12-23': 'day2' }, 'Mer 23 → Giorno 3');
      expect(s.piano()['2026-12-23']).toBe('day2');
      finisci();
      expect(await fatto).toBe(true);
    });

    it('scrive una data per campo, in una scrittura sola, e null per il riposo', async () => {
      const s = servizio();
      await s.carica();
      await s.modifica({ '2026-12-23': 'day2', '2026-12-22': null }, 'x');
      expect(patchFields).toHaveBeenCalledTimes(1);
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-23': 'day2', 'calendario.2026-12-22': null });
      expect(s.piano()).toEqual({ '2026-12-21': 'day0', '2026-12-23': 'day2' });
    });

    it('niente da cambiare, niente scrittura', async () => {
      const s = servizio();
      await s.carica();
      expect(await s.modifica({}, 'x')).toBe(true);
      expect(patchFields).not.toHaveBeenCalled();
      expect(s.ultima()).toBeNull();
    });

    it('si ricorda l\'ultima modifica, con com\'erano le date', async () => {
      const s = servizio();
      await s.carica();
      await s.modifica({ '2026-12-22': 'day3', '2026-12-23': 'day2' }, 'Mar 22 e Mer 23');
      expect(s.ultima()).toEqual({ etichetta: 'Mar 22 e Mer 23', prima: { '2026-12-22': 'day1', '2026-12-23': null } });
    });

    it('se la scrittura fallisce il calendario torna com\'era e non c\'e\' niente da annullare', async () => {
      patchFields.mockRejectedValueOnce(new Error('offline'));
      const s = servizio();
      await s.carica();
      expect(await s.modifica({ '2026-12-23': 'day2', '2026-12-22': null }, 'x')).toBe(false);
      expect(s.piano()).toEqual({ '2026-12-21': 'day0', '2026-12-22': 'day1' });
      expect(s.ultima()).toBeNull();
    });
  });

  describe('annullare', () => {
    it('rimette le date com\'erano e le riscrive', async () => {
      const s = servizio();
      await s.carica();
      await s.modifica({ '2026-12-22': 'day3', '2026-12-23': 'day2' }, 'x');
      patchFields.mockClear();
      expect(await s.annulla()).toBe(true);
      expect(s.piano()).toEqual({ '2026-12-21': 'day0', '2026-12-22': 'day1' });
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-22': 'day1', 'calendario.2026-12-23': null });
      expect(s.ultima()).toBeNull();
    });

    it('una volta sola: la seconda non fa niente', async () => {
      const s = servizio();
      await s.carica();
      await s.modifica({ '2026-12-23': 'day2' }, 'x');
      await s.annulla();
      patchFields.mockClear();
      expect(await s.annulla()).toBe(true);
      expect(patchFields).not.toHaveBeenCalled();
    });

    it('senza modifiche non c\'e\' niente da annullare', async () => {
      const s = servizio();
      await s.carica();
      expect(await s.annulla()).toBe(true);
      expect(patchFields).not.toHaveBeenCalled();
    });

    it('se la scrittura fallisce resta com\'era prima di annullare, e si puo\' riprovare', async () => {
      const s = servizio();
      await s.carica();
      await s.modifica({ '2026-12-23': 'day2' }, 'x');
      patchFields.mockRejectedValueOnce(new Error('offline'));
      expect(await s.annulla()).toBe(false);
      expect(s.piano()['2026-12-23']).toBe('day2');
      expect(s.ultima()).not.toBeNull();
      expect(await s.annulla()).toBe(true);
      expect(s.piano()['2026-12-23']).toBeUndefined();
    });
  });
});
