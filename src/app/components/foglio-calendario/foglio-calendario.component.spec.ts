import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { provideIonicAngular } from '@ionic/angular';
import { FoglioCalendarioComponent } from './foglio-calendario.component';
import { AppStateService } from '../../services/app-state.service';
import { CalendarioService } from '../../services/calendario.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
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
 * Il foglio del calendario: si sceglie un giorno, sotto si vede cosa ha, si da'
 * l'allenamento (di nuovo lo stesso lo toglie) e si puo' farlo per piu' giorni;
 * poi si salva. Oggi e' lunedi' 21 dicembre 2026; dicembre comincia di martedi'.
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

  async function apri(opzioni: { piano?: Record<string, string>; fatti?: string[]; patch?: ReturnType<typeof vi.fn>; oggi?: string; conferma?: boolean } = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date((opzioni.oggi ?? OGGI) + 'T10:00:00'));
    const patchFields = opzioni.patch ?? vi.fn(async () => undefined);
    const confirm = vi.fn(async (_messaggio: string, _opzioni?: unknown) => opzioni.conferma ?? true);
    TestBed.configureTestingModule({
      providers: [
        provideIonicAngular({ mode: 'ios' }),
        { provide: AppStateService, useValue: { load: async () => ({ calendario: opzioni.piano ?? {} }), patchFields } },
        { provide: WorkoutDataService, useValue: { days: giorni } },
        { provide: ConfirmDialogService, useValue: { confirm } },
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
    const attive = () => qa('.cal-scelta').filter(b => b.getAttribute('aria-pressed') === 'true').map(testo);
    const salva = () => q('ion-button.confirm') as HTMLElement & { disabled?: boolean };
    const componente = fixture.debugElement.query(By.directive(FoglioCalendarioComponent)).componentInstance as FoglioCalendarioComponent;
    return { fixture, q, qa, premi, giorno, stato, tag, scelta, attive, salva, componente, patchFields, confirm, calendario: TestBed.inject(CalendarioService) };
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
  });

  describe('oggi si vede sempre', () => {
    it('anche se e\' un giorno di riposo: segnato come oggi, con un segno e non una parola', async () => {
      const { giorno, tag } = await apri({ piano: { '2026-12-22': 'd2' } });
      expect(giorno(21).getAttribute('data-oggi')).toBe('si');
      expect(giorno(21).getAttribute('data-stato')).toBe('riposo');
      // Sotto il numero non c'e' scritto niente: il segno e' del foglio di stile (punto d'accento).
      expect(tag(21)).toBe('');
      expect(testo(giorno(21))).not.toContain('oggi');
    });

    it('se oggi c\'e\' un allenamento resta il suo "G1", e il giorno e\' segnato lo stesso', async () => {
      const { giorno, tag } = await apri({ piano: { '2026-12-21': 'd1' } });
      expect(giorno(21).getAttribute('data-oggi')).toBe('si');
      expect(tag(21)).toBe('G1');
    });

    it('un solo giorno e\' oggi', async () => {
      const { qa } = await apri();
      expect(qa('.cal-giorno[data-oggi="si"]')).toHaveLength(1);
    });

    it('per chi non vede lo dice a parole', async () => {
      const { giorno } = await apri();
      expect(giorno(21).getAttribute('aria-label')).toBe('Lunedì 21, oggi, riposo');
      expect(giorno(22).getAttribute('aria-label')).toBe('Martedì 22, riposo');
    });

    it('in un altro mese non c\'e\' nessun oggi', async () => {
      const { q, qa, premi } = await apri();
      await premi(q('[aria-label="Mese successivo"]')!);
      expect(qa('.cal-giorno[data-oggi="si"]')).toHaveLength(0);
    });
  });

  describe('scegliere un giorno', () => {
    const piano = { '2026-12-22': 'd2', '2026-12-24': 'd3' };

    it('all\'inizio non c\'e\' niente di scelto, e gli allenamenti sono spenti', async () => {
      const { q, qa } = await apri({ piano });
      expect(testo(q('.cal-pannello-titolo'))).toBe('Scegli un giorno');
      expect(qa('.cal-scelta').every(b => (b as HTMLButtonElement).disabled)).toBe(true);
    });

    it('toccarlo lo sceglie: titolo con la data, e gli allenamenti si accendono', async () => {
      const { q, qa, giorno, premi } = await apri({ piano });
      await premi(giorno(23));
      expect(giorno(23).classList.contains('scelto')).toBe(true);
      expect(giorno(23).getAttribute('aria-pressed')).toBe('true');
      expect(testo(q('.cal-pannello-titolo'))).toBe('Mercoledì 23 dicembre');
      expect(qa('.cal-scelta').every(b => !(b as HTMLButtonElement).disabled)).toBe(true);
    });

    it('un giorno di riposo lo dice, e nessun allenamento e\' acceso', async () => {
      const { q, giorno, premi, attive } = await apri({ piano });
      await premi(giorno(23));
      expect(testo(q('.cal-pannello-sotto'))).toBe('Riposo');
      expect(attive()).toEqual([]);
    });

    it('un giorno gia\' impostato mostra subito la sua assegnazione: l\'allenamento acceso e cosa e\'', async () => {
      const { q, giorno, premi, attive } = await apri({ piano });
      await premi(giorno(24));
      expect(attive()).toEqual(['G3']);
      expect(testo(q('.cal-pannello-sotto'))).toBe('G3 · Gambe · 3 esercizi');
    });

    it('sceglierne un altro sposta la scelta, e non tiene il primo', async () => {
      const { giorno, premi, attive } = await apri({ piano });
      await premi(giorno(22));
      await premi(giorno(24));
      expect(giorno(22).classList.contains('scelto')).toBe(false);
      expect(giorno(24).classList.contains('scelto')).toBe(true);
      expect(attive()).toEqual(['G3']);
    });

    it('un giorno passato non si sceglie', async () => {
      const { q, giorno, premi } = await apri({ piano });
      await premi(giorno(15));
      expect(giorno(15).classList.contains('scelto')).toBe(false);
      expect(testo(q('.cal-pannello-titolo'))).toBe('Scegli un giorno');
    });

    it('cambiando mese la scelta si lascia, ma le modifiche restano', async () => {
      const { q, giorno, scelta, premi } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(q('[aria-label="Mese successivo"]')!);
      expect(testo(q('.cal-pannello-titolo'))).toBe('Scegli un giorno');
      expect(testo(q('.cal-riepilogo'))).toBe('1 giorno cambiato, da salvare');
      await premi(q('[aria-label="Mese precedente"]')!);
      expect(giorno(23).querySelector('.cal-tag')!.textContent!.trim()).toBe('G1');
    });
  });

  describe('dare l\'allenamento', () => {
    const piano = { '2026-12-22': 'd2' };

    it('si vede subito sul giorno, ma non si salva: si decide, poi si salva', async () => {
      const { giorno, tag, scelta, premi, patchFields, calendario } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G3'));
      expect(tag(23)).toBe('G3');
      expect(patchFields).not.toHaveBeenCalled();
      expect(calendario.piano()['2026-12-23']).toBeUndefined();
    });

    it('il pannello segue: l\'allenamento scelto e\' acceso e descritto', async () => {
      const { q, giorno, scelta, premi, attive } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G2'));
      expect(attive()).toEqual(['G2']);
      expect(testo(q('.cal-pannello-sotto'))).toBe('G2 · Schiena · 1 esercizio');
    });

    it('di nuovo lo stesso lo toglie: il giorno torna di riposo', async () => {
      const { q, giorno, scelta, premi, tag, attive } = await apri({ piano });
      await premi(giorno(22));
      expect(attive()).toEqual(['G2']);
      await premi(scelta('G2'));
      expect(tag(22)).toBe('');
      expect(attive()).toEqual([]);
      expect(testo(q('.cal-pannello-sotto'))).toBe('Riposo');
      expect(testo(q('.cal-riepilogo'))).toBe('1 giorno cambiato, da salvare');
    });

    it('cambiare idea e rimettere com\'era non e\' una modifica', async () => {
      const { q, giorno, scelta, premi, salva } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G1'));
      expect(testo(q('.cal-riepilogo'))).toBe('1 giorno cambiato, da salvare');
      await premi(scelta('G1'));
      expect(testo(q('.cal-riepilogo'))).toBe('');
      expect(salva().hasAttribute('disabled') || salva().disabled).toBe(true);
    });

    it('un giorno che ha un allenamento lo cambia con un altro', async () => {
      const { giorno, scelta, premi, tag } = await apri({ piano });
      await premi(giorno(22));
      await premi(scelta('G3'));
      expect(tag(22)).toBe('G3');
    });

    it('si puo\' fare per piu\' giorni, uno dopo l\'altro, e il conto sale', async () => {
      const { q, giorno, scelta, premi, tag } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(giorno(25));
      await premi(scelta('G2'));
      await premi(giorno(27));
      await premi(scelta('G3'));
      expect([tag(23), tag(25), tag(27)]).toEqual(['G1', 'G2', 'G3']);
      expect(testo(q('.cal-riepilogo'))).toBe('3 giorni cambiati, da salvare');
    });

    it('con la dieta ON/OFF dice anche quale piano vale, e cambia con l\'allenamento', async () => {
      const { q, giorno, scelta, premi, fixture } = await apri({ piano });
      TestBed.inject(DietDataService).applyDiet(
        [{ id: 'on', name: 'Giorno ON', meals: [] }, { id: 'off', name: 'Giorno OFF', meals: [] }],
        { tipo: 'onoff', inizio: null }
      );
      fixture.detectChanges();
      await premi(giorno(23));
      expect(testo(q('.cal-pannello-dieta'))).toBe('Dieta: Giorno OFF');
      await premi(scelta('G2'));
      expect(testo(q('.cal-pannello-dieta'))).toBe('Dieta: Giorno ON');
    });

    it('con la dieta ciclica o senza piani non dice niente della dieta', async () => {
      const { q, giorno, premi } = await apri({ piano });
      await premi(giorno(23));
      expect(q('.cal-pannello-dieta')).toBeNull();
    });
  });

  describe('l\'intestazione di una colonna', () => {
    it('sceglie tutti quei giorni da oggi a fine mese', async () => {
      const { q, qa, premi } = await apri();
      await premi(qa('.cal-colonna')[1]);
      expect(qa('.cal-giorno.scelto').map(b => testo(b.querySelector('.cal-cerchio')))).toEqual(['22', '29']);
      expect(testo(q('.cal-pannello-titolo'))).toBe('2 giorni scelti');
    });

    it('il lunedi\' comincia da oggi, e i martedi\' passati non ci sono', async () => {
      const { qa, premi } = await apri();
      await premi(qa('.cal-colonna')[0]);
      expect(qa('.cal-giorno.scelto').map(b => testo(b.querySelector('.cal-cerchio')))).toEqual(['21', '28']);
      await premi(qa('.cal-colonna')[1]);
      expect(qa('.cal-giorno.scelto').map(b => testo(b.querySelector('.cal-cerchio')))).toEqual(['22', '29']);
    });

    it('l\'allenamento scelto va a tutti, e salvando si scrive in una volta sola', async () => {
      const { qa, scelta, premi, salva, patchFields, calendario } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(qa('.cal-colonna')[1]);
      await premi(scelta('G3'));
      await premi(salva());
      expect(patchFields).toHaveBeenCalledTimes(1);
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-22': 'd3', 'calendario.2026-12-29': 'd3' });
      expect(calendario.piano()['2026-12-29']).toBe('d3');
    });

    it('giorni con allenamenti diversi: non ne mostra nessuno acceso e dice che non sono uguali', async () => {
      const { q, qa, premi, attive } = await apri({ piano: { '2026-12-22': 'd2' } });
      await premi(qa('.cal-colonna')[1]);
      expect(attive()).toEqual([]);
      expect(testo(q('.cal-pannello-sotto'))).toContain('Non hanno tutti lo stesso allenamento');
    });

    it('se tutti hanno lo stesso allenamento lo mostrano acceso, e toccarlo lo toglie a tutti', async () => {
      const { qa, scelta, premi, attive, tag } = await apri({ piano: { '2026-12-22': 'd2', '2026-12-29': 'd2' } });
      await premi(qa('.cal-colonna')[1]);
      expect(attive()).toEqual(['G2']);
      await premi(scelta('G2'));
      expect([tag(22), tag(29)]).toEqual(['', '']);
    });
  });

  describe('salvare', () => {
    const piano = { '2026-12-22': 'd2' };

    it('senza modifiche il tasto e\' spento', async () => {
      const { salva } = await apri({ piano });
      expect(salva().hasAttribute('disabled') || salva().disabled).toBe(true);
    });

    it('scrive tutte le modifiche insieme, solo le date cambiate, e chiude', async () => {
      const { giorno, scelta, premi, salva, patchFields, calendario, fixture } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(giorno(22));
      await premi(scelta('G2')); // toglie: era d2
      await premi(salva());
      await vi.waitFor(() => expect(fixture.componentInstance.chiusure).toBe(1));
      expect(patchFields).toHaveBeenCalledTimes(1);
      expect(patchFields).toHaveBeenCalledWith({ 'calendario.2026-12-23': 'd1', 'calendario.2026-12-22': null });
      expect(calendario.piano()).toEqual({ '2026-12-23': 'd1' });
    });

    it('chiudere dopo aver salvato non chiede niente', async () => {
      const { giorno, scelta, premi, salva, confirm, fixture } = await apri({ piano });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(salva());
      await vi.waitFor(() => expect(fixture.componentInstance.chiusure).toBe(1));
      expect(confirm).not.toHaveBeenCalled();
    });

    it('se la scrittura fallisce il foglio resta aperto, con le modifiche, e si puo\' riprovare', async () => {
      const patch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
      const { q, giorno, scelta, premi, salva, calendario, fixture } = await apri({ piano, patch });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(salva());
      expect(fixture.componentInstance.chiusure).toBe(0);
      expect(testo(q('.cal-riepilogo'))).toBe('1 giorno cambiato, da salvare');
      expect(calendario.piano()['2026-12-23']).toBeUndefined();
      await premi(salva());
      await vi.waitFor(() => expect(fixture.componentInstance.chiusure).toBe(1));
      expect(calendario.piano()['2026-12-23']).toBe('d1');
    });
  });

  describe('uscire', () => {
    it('"Annulla" senza modifiche chiude senza chiedere', async () => {
      const { q, premi, confirm, fixture } = await apri();
      await premi(q('ion-button.cancel')!);
      expect(fixture.componentInstance.chiusure).toBe(1);
      expect(confirm).not.toHaveBeenCalled();
    });

    it('con modifiche chiede prima di scartarle, e se si rinuncia il foglio resta com\'e\'', async () => {
      const { q, giorno, scelta, premi, confirm, fixture, tag } = await apri({ conferma: false });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(q('ion-button.cancel')!);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(confirm.mock.calls[0][0]).toBe('Scartare le modifiche al calendario?');
      expect(fixture.componentInstance.chiusure).toBe(0);
      expect(tag(23)).toBe('G1');
    });

    it('confermando chiude, e niente e\' stato scritto', async () => {
      const { q, giorno, scelta, premi, fixture, patchFields } = await apri({ conferma: true });
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(q('ion-button.cancel')!);
      await vi.waitFor(() => expect(fixture.componentInstance.chiusure).toBe(1));
      expect(patchFields).not.toHaveBeenCalled();
    });

    it('trascinare il foglio o toccare lo sfondo, con modifiche, chiede lo stesso', async () => {
      const { giorno, scelta, premi, componente, confirm } = await apri({ conferma: false });
      expect(await componente.puoChiudere()).toBe(true);
      await premi(giorno(23));
      await premi(scelta('G1'));
      expect(await componente.puoChiudere()).toBe(false);
      expect(confirm).toHaveBeenCalledTimes(1);
    });

    it('riaprendolo parte pulito: niente modifiche, niente giorni scelti, il mese di oggi', async () => {
      const { q, giorno, scelta, premi, componente, fixture } = await apri();
      await premi(giorno(23));
      await premi(scelta('G1'));
      await premi(q('[aria-label="Mese successivo"]')!);
      componente.preparaFoglio();
      fixture.detectChanges();
      expect(componente.haModifiche()).toBe(false);
      expect(componente.selezione()).toEqual([]);
      expect(componente.mese()).toBe('2026-12');
    });
  });
});
