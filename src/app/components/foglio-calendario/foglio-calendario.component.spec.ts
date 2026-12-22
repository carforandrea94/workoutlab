import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideIonicAngular } from '@ionic/angular';
import { FoglioCalendarioComponent } from './foglio-calendario.component';
import { AppStateService } from '../../services/app-state.service';
import { CalendarioService } from '../../services/calendario.service';
import { DietDataService } from '../../services/diet-data.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';
import { WorkoutDataService } from '../../services/workout-data.service';

@Component({
  standalone: true,
  imports: [FoglioCalendarioComponent],
  template: `<app-foglio-calendario [aperto]="aperto()" (chiudi)="chiusure = chiusure + 1; aperto.set(false)"></app-foglio-calendario>`
})
class Prova {
  readonly aperto = signal(false);
  chiusure = 0;
}

/**
 * Il foglio del calendario: si fissano e si cambiano i giorni del mese col
 * pennello, un tocco alla volta, e ogni tocco vale subito. Oggi e' lunedi' 21
 * dicembre 2026; dicembre comincia di martedi'.
 */
describe('FoglioCalendarioComponent', () => {
  const OGGI = '2026-12-21';
  const giorni = [
    { id: 'd1', label: 'Petto e tricipiti', rec: '90"', ex: [{}, {}] },
    { id: 'd2', label: 'Schiena', rec: '90"', ex: [{}] },
    { id: 'd3', label: 'Gambe', rec: '90"', ex: [{}, {}, {}] }
  ];

  afterEach(() => vi.useRealTimers());

  const foglio = () => Array.from(document.querySelectorAll<HTMLElement>('ion-modal.foglio-calendario')).pop() ?? null;
  const testo = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  async function apri(opzioni: { piano?: Record<string, string>; fatti?: string[]; patch?: ReturnType<typeof vi.fn>; oggi?: string } = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date((opzioni.oggi ?? OGGI) + 'T10:00:00'));
    const patchFields = opzioni.patch ?? vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular({ mode: 'ios' }),
        { provide: AppStateService, useValue: { load: async () => ({ calendario: opzioni.piano ?? {} }), patchFields } },
        { provide: WorkoutDataService, useValue: { days: giorni } },
        { provide: WeeklyProgressService, useValue: { sedute: () => (opzioni.fatti ?? []).map(date => ({ dayId: 'd1', date })), caricato: true, refresh: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(Prova);
    fixture.detectChanges();
    fixture.componentInstance.aperto.set(true);
    fixture.detectChanges();
    await vi.waitFor(() => expect(foglio()?.querySelector('.bottomsheet')).not.toBeNull());
    // Il piano si legge all'apertura: si aspetta che sia arrivato.
    await vi.waitFor(() => expect(TestBed.inject(CalendarioService).caricato()).toBe(true));
    fixture.detectChanges();
    const q = (sel: string) => foglio()!.querySelector<HTMLElement>(sel);
    const qa = (sel: string) => Array.from(foglio()!.querySelectorAll<HTMLElement>(sel));
    const premi = async (el: HTMLElement) => { el.click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    /** Il giorno del mese, per numero. */
    const giorno = (n: number) => qa('.cal-giorno').find(b => testo(b.querySelector('.cal-cerchio')) === String(n))!;
    const stato = (n: number) => giorno(n).getAttribute('data-stato');
    const tag = (n: number) => testo(giorno(n).querySelector('.cal-tag'));
    const scelta = (t: string) => qa('.cal-scelta').find(b => testo(b) === t)!;
    return { fixture, q, qa, premi, giorno, stato, tag, scelta, patchFields, calendario: TestBed.inject(CalendarioService) };
  }

  describe('il mese', () => {
    it('si apre su dicembre 2026, con una colonna per giorno della settimana', async () => {
      const { q, qa } = await apri();
      expect(testo(q('.cal-titolo'))).toBe('Dicembre 2026');
      expect(qa('.cal-colonna').map(testo)).toEqual(['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']);
    });

    it('31 giorni e quattro caselle vuote: dicembre comincia di martedi\'', async () => {
      const { qa } = await apri();
      expect(qa('.cal-giorno')).toHaveLength(31);
      expect(qa('.cal-vuoto')).toHaveLength(4);
    });

    it('si sfoglia avanti e indietro, anche a cavallo dell\'anno', async () => {
      const { q, premi } = await apri();
      await premi(q('[aria-label="Mese successivo"]')!);
      expect(testo(q('.cal-titolo'))).toBe('Gennaio 2027');
      await premi(q('[aria-label="Mese precedente"]')!);
      await premi(q('[aria-label="Mese precedente"]')!);
      expect(testo(q('.cal-titolo'))).toBe('Novembre 2026');
    });

    it('un mese gia\' passato non si cambia: i giorni sono spenti', async () => {
      const { q, qa, premi } = await apri();
      await premi(q('[aria-label="Mese precedente"]')!);
      expect(qa('.cal-giorno').every(b => (b as HTMLButtonElement).disabled)).toBe(true);
    });
  });

  describe('com\'e\' ogni giorno', () => {
    const piano = { '2026-12-01': 'd2', '2026-12-15': 'd1', '2026-12-21': 'd1', '2026-12-22': 'd2', '2026-12-24': 'd3' };

    it('fatto, saltato, oggi, in programma e riposo', async () => {
      const { stato } = await apri({ piano, fatti: ['2026-12-01'] });
      expect(stato(1)).toBe('fatto');
      expect(stato(15)).toBe('saltato');
      expect(stato(21)).toBe('oggi');
      expect(stato(22)).toBe('in-programma');
      expect(stato(23)).toBe('riposo');
    });

    it('sotto il numero c\'e\' l\'allenamento, "G1", "G2"...; un giorno fatto senza programma ha il puntino', async () => {
      const { tag } = await apri({ piano, fatti: ['2026-12-01', '2026-12-09'] });
      expect(tag(22)).toBe('G2');
      expect(tag(24)).toBe('G3');
      expect(tag(1)).toBe('G2');
      expect(tag(9)).toBe('•');
      expect(tag(23)).toBe('');
    });

    it('un allenamento che la scheda non ha piu\' si legge "G?", non sparisce', async () => {
      const { tag } = await apri({ piano: { '2026-12-22': 'day9' } });
      expect(tag(22)).toBe('G?');
    });

    it('il passato e\' spento, da oggi in avanti si tocca', async () => {
      const { giorno } = await apri({ piano });
      expect((giorno(20) as HTMLButtonElement).disabled).toBe(true);
      expect((giorno(21) as HTMLButtonElement).disabled).toBe(false);
      expect((giorno(31) as HTMLButtonElement).disabled).toBe(false);
    });

    it('per chi non vede dice tutto a parole', async () => {
      const { giorno } = await apri({ piano, fatti: ['2026-12-01'] });
      expect(giorno(1).getAttribute('aria-label')).toBe('Martedì 1, fatto, Schiena');
      expect(giorno(15).getAttribute('aria-label')).toBe('Martedì 15, saltato, Petto e tricipiti');
      expect(giorno(21).getAttribute('aria-label')).toBe('Lunedì 21, oggi, Petto e tricipiti');
      expect(giorno(22).getAttribute('aria-label')).toBe('Martedì 22, Schiena');
      expect(giorno(23).getAttribute('aria-label')).toBe('Mercoledì 23, riposo');
    });
  });

  describe('il pennello', () => {
    it('parte dal primo allenamento: riposo e uno per giorno della scheda, G1 scelto', async () => {
      const { qa, q } = await apri();
      expect(qa('.cal-scelta').map(testo)).toEqual(['Riposo', 'G1', 'G2', 'G3']);
      expect(qa('.cal-scelta').map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false']);
      expect(testo(q('.cal-pennello-valore'))).toBe('Petto e tricipiti · 2 esercizi');
    });

    it('scegliendone un altro lo dice, anche il riposo', async () => {
      const { q, scelta, premi } = await apri();
      await premi(scelta('G3'));
      expect(testo(q('.cal-pennello-valore'))).toBe('Gambe · 3 esercizi');
      await premi(scelta('Riposo'));
      expect(testo(q('.cal-pennello-valore'))).toBe('Riposo');
    });
  });

  describe('toccare un giorno', () => {
    it('gli da\' l\'allenamento del pennello, subito, e lo scrive', async () => {
      const { giorno, scelta, premi, calendario, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G3'));
      await premi(giorno(23));
      expect(calendario.piano()['2026-12-23']).toBe('d3');
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-23': 'd3' });
    });

    it('lo dice sotto, con la via per annullare: "Mer 23 → Giorno..."', async () => {
      const { q, giorno, scelta, premi } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G2'));
      await premi(giorno(23));
      expect(testo(q('.cal-ultima-testo'))).toBe('Mer 23 → Schiena');
      expect(q('.cal-annulla')).not.toBeNull();
    });

    it('toccarne uno che ha gia\' quell\'allenamento lo toglie: torna riposo', async () => {
      const { giorno, scelta, premi, calendario, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G2'));
      await premi(giorno(22));
      expect(calendario.piano()['2026-12-22']).toBeUndefined();
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-22': null });
    });

    it('con il pennello del riposo toglie l\'allenamento, e su un giorno gia\' di riposo non fa niente', async () => {
      const { giorno, scelta, premi, calendario, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('Riposo'));
      await premi(giorno(22));
      expect(calendario.piano()['2026-12-22']).toBeUndefined();
      patchFields.mockClear();
      await premi(giorno(23));
      expect(patchFields).not.toHaveBeenCalled();
    });

    it('un giorno passato non si cambia, nemmeno toccandolo', async () => {
      const { giorno, premi, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(giorno(15));
      expect(patchFields).not.toHaveBeenCalled();
    });

    it('oggi si cambia', async () => {
      const { giorno, scelta, premi, calendario } = await apri({ piano: { '2026-12-21': 'd1' } });
      await premi(scelta('G2'));
      await premi(giorno(21));
      expect(calendario.piano()['2026-12-21']).toBe('d2');
    });

    it('il giorno appena cambiato e\' segnato', async () => {
      const { giorno, premi } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(giorno(23));
      expect(giorno(23).classList.contains('appena')).toBe(true);
      expect(giorno(24).classList.contains('appena')).toBe(false);
    });
  });

  describe('l\'intestazione di una colonna', () => {
    it('riempie tutti quei giorni da oggi a fine mese, in una scrittura sola', async () => {
      const { q, qa, scelta, premi, calendario, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G3'));
      // I martedi' da oggi: il 22 (gia' d2, cambia) e il 29.
      await premi(qa('.cal-colonna')[1]);
      expect(calendario.piano()['2026-12-22']).toBe('d3');
      expect(calendario.piano()['2026-12-29']).toBe('d3');
      expect(calendario.piano()['2026-12-15']).toBeUndefined();
      expect(patchFields).toHaveBeenCalledTimes(1);
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-22': 'd3', 'calendario.2026-12-29': 'd3' });
      expect(testo(q('.cal-ultima-testo'))).toBe('Martedì → Gambe · 2 giorni');
    });

    it('con il riposo toglie quelli che hanno un allenamento', async () => {
      const { qa, scelta, premi, calendario } = await apri({ piano: { '2026-12-24': 'd3', '2026-12-31': 'd1', '2026-12-25': 'd2' } });
      await premi(scelta('Riposo'));
      await premi(qa('.cal-colonna')[3]);
      expect(calendario.piano()).toEqual({ '2026-12-25': 'd2' });
    });

    it('se non c\'e\' niente da cambiare non scrive', async () => {
      const { qa, scelta, premi, patchFields } = await apri();
      await premi(scelta('Riposo'));
      await premi(qa('.cal-colonna')[0]);
      expect(patchFields).not.toHaveBeenCalled();
    });
  });

  describe('annullare', () => {
    it('toglie l\'ultima modifica e rimette il giorno com\'era', async () => {
      const { q, giorno, scelta, premi, calendario, patchFields } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G3'));
      await premi(giorno(22));
      expect(calendario.piano()['2026-12-22']).toBe('d3');
      patchFields.mockClear();
      await premi(q('.cal-annulla')!);
      expect(calendario.piano()['2026-12-22']).toBe('d2');
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-22': 'd2' });
      expect(q('.cal-annulla')).toBeNull();
      expect(testo(q('.cal-ultima-testo'))).toBe('Ogni tocco vale subito.');
    });

    it('prima di cambiare qualcosa non c\'e\' niente da annullare', async () => {
      const { q } = await apri();
      expect(q('.cal-annulla')).toBeNull();
      expect(testo(q('.cal-ultima-testo'))).toBe('Ogni tocco vale subito.');
    });
  });

  describe('la dieta ON/OFF', () => {
    const dieta = () => {
      TestBed.inject(DietDataService).applyDiet(
        [{ id: 'on', name: 'Giorno ON', meals: [] }, { id: 'off', name: 'Giorno OFF', meals: [] }],
        { tipo: 'onoff', inizio: null }
      );
    };

    it('assegnando un giorno dice anche quale piano della dieta vale', async () => {
      const { q, giorno, scelta, premi, fixture } = await apri({ piano: { '2026-12-22': 'd2' } });
      dieta();
      fixture.detectChanges();
      await premi(scelta('G2'));
      await premi(giorno(23));
      expect(testo(q('.cal-ultima-testo'))).toBe('Mer 23 → Schiena · dieta Giorno ON');
    });

    it('il riposo dice il piano del riposo', async () => {
      const { q, giorno, scelta, premi } = await apri({ piano: { '2026-12-22': 'd2' } });
      dieta();
      await premi(scelta('Riposo'));
      await premi(giorno(22));
      expect(testo(q('.cal-ultima-testo'))).toBe('Mar 22 → Riposo · dieta Giorno OFF');
    });

    it('con la dieta ciclica non dice niente: il piano non dipende dall\'allenamento', async () => {
      const { q, giorno, scelta, premi } = await apri({ piano: { '2026-12-22': 'd2' } });
      TestBed.inject(DietDataService).applyDiet(
        [{ id: 'a', name: 'Giorno 1', meals: [] }], { tipo: 'ciclica', inizio: '2026-12-01' }
      );
      await premi(scelta('G2'));
      await premi(giorno(23));
      expect(testo(q('.cal-ultima-testo'))).toBe('Mer 23 → Schiena');
    });

    it('senza piani, o senza un piano per quel tipo di giorno, non dice niente', async () => {
      const { q, giorno, scelta, premi } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(scelta('G2'));
      await premi(giorno(23));
      expect(testo(q('.cal-ultima-testo'))).toBe('Mer 23 → Schiena');
    });
  });

  describe('chiudere', () => {
    it('"Fine" chiude il foglio, e non tocca il calendario', async () => {
      const { q, fixture, premi, patchFields } = await apri();
      await premi(q('.cal-fine')!);
      expect(fixture.componentInstance.chiusure).toBe(1);
      expect(patchFields).not.toHaveBeenCalled();
    });
  });
});
