import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, vi } from 'vitest';
import { providerPagina } from '../../../test-support/pagina';
import { DietaComponent } from './dieta.component';
import { DietDataService } from '../../services/diet-data.service';
import { WorkoutDataService } from '../../services/workout-data.service';
import { ProtocolService } from '../../services/protocol.service';
import { NavController } from '@ionic/angular';
import { AppStateService } from '../../services/app-state.service';
import { todayLocalISO } from '../../core/utils/date.util';
import { GiornoService } from '../../core/giorno.service';
import { CicloDieta, ScelteOnOff } from '../../core/utils/dieta-ciclo.util';
import { CalendarioService } from '../../services/calendario.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';

/**
 * La radice della Dieta e' un elenco di piani. Prima ogni card diceva solo
 * "12 alimenti" (e aveva un "+" che non aggiungeva niente): non c'era modo di
 * sapere da li' a che punto si e' con i pasti di oggi.
 */
describe('DietaComponent — le card dei piani', () => {
  const pasto = (id: string) => ({
    id, name: id, combinations: [{ id: id + 'c', label: 'Base', carb: { name: 'Riso', qty: '80 g' }, protein: null, fat: null }],
    alternatives: { carb: [], protein: [], fat: [] }, supplements: []
  });
  const piani = [
    { id: 'p1', name: 'Giorno ON', meals: [pasto('m1'), pasto('m2'), pasto('m3'), pasto('m4')] },
    { id: 'p2', name: 'Giorno OFF', meals: [pasto('m5'), pasto('m6')] }
  ];

  async function monta(stato: { mealsCompletion: any } | 'errore' = { mealsCompletion: null }, ciclo: CicloDieta = { tipo: 'onoff', inizio: null }, diet: any[] = piani) {
    TestBed.configureTestingModule({
      imports: [DietaComponent],
      providers: [
        ...providerPagina(),
        { provide: DietDataService, useValue: { diet, ciclo: signal(ciclo), scelte: signal({}) } },
        { provide: CalendarioService, useValue: { piano: signal({}), caricato: signal(true), carica: vi.fn(async () => undefined) } },
        { provide: WeeklyProgressService, useValue: { sedute: () => [], refresh: vi.fn(async () => undefined) } },
        { provide: AppStateService, useValue: { load: stato === 'errore' ? vi.fn().mockRejectedValue(new Error('offline')) : vi.fn(async () => stato) } }
      ]
    });
    const fixture = TestBed.createComponent(DietaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const metaDi = () => Array.from(root.querySelectorAll<HTMLElement>('.diet-card .meta')).map(m => m.textContent!.replace(/\s+/g, ' ').trim());
    const segni = () => Array.from(root.querySelectorAll<HTMLElement>('ion-item.diet-card ion-avatar')).map(a =>
      (a.classList.contains('prossimo') ? 'pieno ' : '') + (a.querySelector('app-icona')?.getAttribute('name') ?? a.textContent!.trim()));
    const badge = () => Array.from(root.querySelectorAll<HTMLElement>('ion-item.diet-card')).map(c => c.querySelector('ion-badge.stato')?.textContent?.trim() ?? '');
    const nota = () => root.querySelector('.ciclo-nota')?.textContent?.trim() ?? null;
    const intestazione = () => root.querySelector('ion-list-header.sezione .sezione-nota')?.textContent?.trim() ?? null;
    return { fixture, root, metaDi, segni, badge, nota, intestazione };
  }

  it('ogni card dice a che punto e\' con i pasti di oggi, oltre agli alimenti', async () => {
    const { metaDi } = await monta({ mealsCompletion: { date: todayLocalISO(), done: { m1: true, m2: true, m3: false } } });
    expect(metaDi()).toEqual(['2/4 pasti oggi · 4 alimenti', '0/2 pasti oggi · 2 alimenti']);
  });

  it('senza niente di segnato e' + "'" + ' tutto a zero', async () => {
    const { metaDi } = await monta({ mealsCompletion: null });
    expect(metaDi()).toEqual(['0/4 pasti oggi · 4 alimenti', '0/2 pasti oggi · 2 alimenti']);
  });

  it('i pasti segnati un altro giorno non contano: oggi si riparte da zero', async () => {
    const { metaDi } = await monta({ mealsCompletion: { date: '2020-01-01', done: { m1: true, m2: true } } });
    expect(metaDi()[0]).toBe('0/4 pasti oggi · 4 alimenti');
  });

  it('se lo stato non si legge le card restano, senza avanzamento inventato', async () => {
    const { metaDi } = await monta('errore');
    expect(metaDi()).toEqual(['0/4 pasti oggi · 4 alimenti', '0/2 pasti oggi · 2 alimenti']);
  });

  it('in alto a destra lo Storico, poi la lista della spesa', async () => {
    const { root } = await monta();
    const tasti = Array.from(root.querySelectorAll<HTMLElement>('ion-header:not([collapse]) ion-buttons[slot=end] ion-button.navicon'));
    expect(tasti.map(t => [t.getAttribute('routerLink'), t.getAttribute('aria-label'), t.querySelector('app-icona')!.getAttribute('name')])).toEqual([
      ['/dieta/storico', 'Storico', 'time'],
      ['/dieta/lista-spesa', 'Lista della spesa', 'cart']
    ]);
    expect(tasti.every(t => t.getAttribute('routerDirection') === 'forward')).toBe(true);
  });

  it('l\'icona dice "piano alimentare", non "aggiungi"', async () => {
    const { root } = await monta();
    const icone = Array.from(root.querySelectorAll('.diet-card ion-avatar app-icona')).map(i => i.getAttribute('name'));
    expect(icone).toEqual(['restaurant', 'restaurant']);
    // Righe che si aprono: il chevron di iOS lo dice prima del tocco.
    const card = Array.from(root.querySelectorAll<HTMLElement & { button?: boolean; detail?: boolean }>('ion-item.diet-card'));
    expect(card.map(c => [c.button, c.detail])).toEqual([[true, true], [true, true]]);
  });

  it('rientrando sulla pagina si rilegge: dal dettaglio si puo\' aver segnato un pasto', async () => {
    const { fixture, metaDi } = await monta({ mealsCompletion: null });
    const stato = TestBed.inject(AppStateService) as any;
    stato.load.mockResolvedValue({ mealsCompletion: { date: todayLocalISO(), done: { m1: true } } });

    fixture.componentInstance.ionViewWillEnter();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(metaDi()[0]).toBe('1/4 pasti oggi · 4 alimenti');
  });

  describe('a mezzanotte', () => {
    afterEach(() => vi.useRealTimers());

    it('con la pagina aperta i pasti di ieri tornano a zero da soli', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 9, 25, 23, 59));
      const { metaDi } = await monta({ mealsCompletion: { date: '2026-10-25', done: { m1: true, m2: true, m5: true } } });
      expect(metaDi()).toEqual(['2/4 pasti oggi · 4 alimenti', '1/2 pasti oggi · 2 alimenti']);

      // Il giorno cambia; nessun tocco, nessuna rilettura, nessun detectChanges.
      vi.setSystemTime(new Date(2026, 9, 26, 0, 0, 1));
      TestBed.inject(GiornoService).controlla();
      expect(metaDi()).toEqual(['0/4 pasti oggi · 4 alimenti', '0/2 pasti oggi · 2 alimenti']);
      expect((TestBed.inject(AppStateService) as any).load).toHaveBeenCalledTimes(1);
    });
  });

  describe('il tipo di dieta', () => {
    afterEach(() => vi.useRealTimers());
    const giorni = [
      { id: 'g1', name: 'Giorno 1', meals: [pasto('a1')] },
      { id: 'g2', name: 'Giorno 2', meals: [pasto('a2')] },
      { id: 'g3', name: 'Giorno 3', meals: [pasto('a3')] }
    ];
    const ciclica = (inizio: string | null): CicloDieta => ({ tipo: 'ciclica', inizio });
    // Lunedi' 26 ottobre 2026.
    const oggi = () => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 9, 26, 9, 0)); };

    it('ON/OFF: ogni piano col suo segno (non il numero del ciclo) e, senza calendario, "di oggi" e\' il riposo', async () => {
      oggi();
      const { segni, badge, nota, intestazione } = await monta();
      expect(segni()).toEqual(['restaurant', 'restaurant']);
      expect(badge()).toEqual(['', 'Oggi']);
      // La nota del ciclo e' della ciclica: il consiglio ON/OFF ha la sua.
      expect(nota()).toBeNull();
      expect(intestazione()).toBeNull();
    });

    it('ciclica: il numero nel ciclo, il piano di oggi pieno col badge, e cosa tocca domani', async () => {
      oggi();
      // Cominciato sabato 24: sabato Giorno 1, domenica Giorno 2, oggi Giorno 3.
      const { segni, badge, nota, intestazione } = await monta(undefined, ciclica('2026-10-24'), giorni);
      expect(segni()).toEqual(['1', '2', 'pieno 3']);
      expect(badge()).toEqual(['', '', 'Oggi']);
      expect(intestazione()).toBe('ciclo di 3 giorni');
      expect(nota()).toBe('Domani si riparte dal primo: Giorno 1.');
    });

    it('a metà ciclo dice il piano di domani', async () => {
      oggi();
      const { badge, nota } = await monta(undefined, ciclica('2026-10-26'), giorni);
      expect(badge()).toEqual(['Oggi', '', '']);
      expect(nota()).toBe('Domani tocca Giorno 2.');
    });

    it('a mezzanotte, a pagina aperta, il piano di oggi passa al successivo da solo', async () => {
      oggi();
      const { badge, nota } = await monta(undefined, ciclica('2026-10-26'), giorni);
      vi.setSystemTime(new Date(2026, 9, 27, 0, 0, 1));
      TestBed.inject(GiornoService).controlla();
      expect(badge()).toEqual(['', 'Oggi', '']);
      expect(nota()).toBe('Domani tocca Giorno 3.');
    });

    it('prima del primo giorno nessun piano e\' di oggi, e la riga dice quando comincia', async () => {
      oggi();
      const { segni, badge, nota } = await monta(undefined, ciclica('2026-11-02'), giorni);
      expect(segni()).toEqual(['1', '2', '3']);
      expect(badge()).toEqual(['', '', '']);
      expect(nota()).toBe('Il ciclo comincia lunedì 2 novembre, col primo piano.');
    });

    it('senza primo giorno lo dice, e dove si sceglie', async () => {
      oggi();
      const { badge, nota } = await monta(undefined, ciclica(null), giorni);
      expect(badge()).toEqual(['', '', '']);
      expect(nota()).toBe('Manca il primo giorno del ciclo: si sceglie nel protocollo, nella Dieta del builder.');
    });

    it('un ciclo di un piano solo: sempre lui, e niente da dire su domani', async () => {
      oggi();
      const { badge, nota, intestazione } = await monta(undefined, ciclica('2026-10-20'), [giorni[0]]);
      expect(badge()).toEqual(['Oggi']);
      expect(intestazione()).toBe('ciclo di 1 giorno');
      expect(nota()).toBeNull();
    });
  });
});

/**
 * Senza piani la Dieta dice la cosa giusta: se manca il protocollo, parte l'invito del primo avvio
 * (non il giro Protocolli > Nuovo); se il protocollo c'e' e non ha una dieta, non si dice "non hai
 * un protocollo attivo" e si porta a completarlo.
 */
describe('DietaComponent — senza piani', () => {
  @Component({ standalone: true, template: '' })
  class Vuota {}

  async function monta(protocolId: string) {
    const protocolSvc = { create: vi.fn(async () => 'nuovo1') };
    TestBed.configureTestingModule({
      imports: [DietaComponent],
      providers: [
        ...providerPagina([
          { path: 'scheda/protocolli/aggiorna-pdf/:protocolId', component: Vuota },
          { path: 'scheda/protocolli/builder/:protocolId', component: Vuota }
        ]),
        { provide: DietDataService, useValue: { diet: [], ciclo: signal({ tipo: 'onoff', inizio: null }), scelte: signal({}) } },
        { provide: CalendarioService, useValue: { piano: signal({}), caricato: signal(true), carica: vi.fn(async () => undefined) } },
        { provide: WeeklyProgressService, useValue: { sedute: () => [], refresh: vi.fn(async () => undefined) } },
        { provide: WorkoutDataService, useValue: { protocolId } },
        { provide: AppStateService, useValue: { load: vi.fn(async () => ({ mealsCompletion: null })) } },
        { provide: ProtocolService, useValue: protocolSvc }
      ]
    });
    const nav = TestBed.inject(NavController);
    const apre = vi.spyOn(nav, 'navigateForward').mockResolvedValue(true);
    const fixture = TestBed.createComponent(DietaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const testo = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return { fixture, root, testo, protocolSvc, apre, router: TestBed.inject(Router) };
  }

  it('senza protocollo c\'e\' l\'invito del primo avvio, con le due strade a un tocco', async () => {
    const { root, testo, protocolSvc, apre } = await monta('');
    const invito = root.querySelector('app-invito-primo-avvio')!;
    expect(testo(invito.querySelector('strong'))).toBe('Carica il tuo protocollo');
    expect(testo(invito)).toContain('Scheda, dieta e corsa stanno nello stesso protocollo');
    expect(testo(invito.querySelector('ion-button.savebtn'))).toBe('Importa il piano');
    expect(invito.querySelector('ion-button.savebtn')!.getAttribute('routerLink')).toBe('/scheda/protocolli/importa-pdf');
    expect(testo(invito.querySelector('ion-button.invito-mano'))).toBe('Scrivilo a mano');
    expect(root.querySelector('.dieta-vuota')).toBeNull();
    expect(testo(root)).not.toContain('Vai ai protocolli');

    invito.querySelector<HTMLElement>('ion-button.invito-mano')!.click();
    await vi.waitFor(() => expect(apre).toHaveBeenCalledWith(['/scheda/protocolli/builder', 'nuovo1']));
    expect(protocolSvc.create).toHaveBeenCalledTimes(1);
  });

  it('con un protocollo senza dieta non dice che manca il protocollo: dice che manca la dieta', async () => {
    const { root, testo } = await monta('p7');
    const vuota = root.querySelector('.dieta-vuota')!;
    expect(testo(vuota.querySelector('strong'))).toBe('Il tuo protocollo non ha ancora una dieta');
    expect(testo(root)).not.toContain('Non hai ancora un protocollo attivo');
    expect(root.querySelector('app-invito-primo-avvio')).toBeNull();
  });

  it('con un protocollo senza dieta si porta a completarlo: importare la dieta o builder, sul suo protocollo', async () => {
    const { root, testo, router, fixture } = await monta('p7');
    const pdf = root.querySelector<HTMLElement>('.dieta-vuota ion-button.savebtn')!;
    const mano = root.querySelector<HTMLElement>('.dieta-vuota ion-button.dieta-mano')!;
    expect(testo(pdf)).toBe('Importa la dieta');
    expect(testo(mano)).toBe('Scrivila a mano');

    // Le due strade vanno al protocollo che c'e' (aggiorna il piano, builder), non all'elenco.
    pdf.click();
    await vi.waitFor(() => expect(router.url).toBe('/scheda/protocolli/aggiorna-pdf/p7'));
    mano.click();
    await vi.waitFor(() => expect(router.url).toBe('/scheda/protocolli/builder/p7'));
    fixture.destroy();
  });
});

/**
 * Nell'ON/OFF i piani sono alternative. Col calendario l'app sa se oggi ci si
 * allena: indica il piano dell'allenamento o quello del riposo, come la ciclica
 * indica il piano di oggi. Se il mese non e' pianificato non indica niente.
 */
describe('DietaComponent — quale piano seguire oggi, nell\'ON/OFF', () => {
  const pasto = (id: string) => ({
    id, name: id, combinations: [{ id: id + 'c', label: 'Base', carb: { name: 'Riso', qty: '80 g' }, protein: null, fat: null }],
    alternatives: { carb: [], protein: [], fat: [] }, supplements: []
  });
  const piani = [
    { id: 'on', name: 'Giorno ON', meals: [pasto('m1')] },
    { id: 'off', name: 'Giorno OFF', meals: [pasto('m2')] },
    { id: 'rif', name: 'Rifeed', meals: [pasto('m3')] }
  ];
  const giorni = [{ id: 'd1', label: 'Petto' }, { id: 'd2', label: 'Schiena' }];
  const piano = { '2026-12-21': 'd1', '2026-12-22': 'd2', '2026-12-28': 'd1' };

  afterEach(() => vi.useRealTimers());

  async function monta(opzioni: {
    oggi?: string; piano?: Record<string, string>; fatti?: string[]; scelte?: ScelteOnOff; ciclo?: CicloDieta; diet?: any[];
  } = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date((opzioni.oggi ?? '2026-12-21') + 'T10:00:00'));
    TestBed.configureTestingModule({
      imports: [DietaComponent],
      providers: [
        ...providerPagina(),
        { provide: DietDataService, useValue: { diet: opzioni.diet ?? piani, ciclo: signal(opzioni.ciclo ?? { tipo: 'onoff', inizio: null }), scelte: signal(opzioni.scelte ?? {}) } },
        { provide: WorkoutDataService, useValue: { days: giorni, protocolId: 'p1' } },
        { provide: AppStateService, useValue: { load: vi.fn(async () => ({ mealsCompletion: null })) } },
        { provide: CalendarioService, useValue: { piano: signal(opzioni.piano ?? piano), caricato: signal(true), carica: vi.fn(async () => undefined) } },
        { provide: WeeklyProgressService, useValue: { sedute: () => (opzioni.fatti ?? []).map(date => ({ dayId: 'd1', date })), refresh: vi.fn(async () => undefined) } }
      ]
    });
    const fixture = TestBed.createComponent(DietaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const righe = () => Array.from(root.querySelectorAll<HTMLElement>('ion-item.diet-card'));
    const badge = () => righe().map(r => r.querySelector('ion-badge.stato')?.textContent?.trim() ?? '');
    const pieni = () => righe().map(r => r.querySelector('ion-avatar')!.classList.contains('icona'));
    const nota = () => root.querySelector('.consiglio-nota')?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const pulsante = () => root.querySelector<HTMLElement>('ion-button.apri-calendario');
    return { fixture, root, badge, pieni, nota, pulsante };
  }

  it('oggi ci si allena: il piano dell\'allenamento ha "Oggi" e il segno pieno, gli altri si spengono', async () => {
    const { badge, pieni } = await monta();
    expect(badge()).toEqual(['Oggi', '', '']);
    expect(pieni()).toEqual([true, false, false]);
  });

  it('lo dice a parole, con l\'allenamento di oggi e quello di domani', async () => {
    const { nota } = await monta();
    expect(nota()).toBe('Oggi ti alleni (Petto): segui Giorno ON.Domani ti alleni (Schiena): Giorno ON.');
  });

  it('oggi e\' riposo: tocca il piano del riposo, e domani', async () => {
    const { badge, pieni, nota } = await monta({ oggi: '2026-12-23' });
    expect(badge()).toEqual(['', 'Oggi', '']);
    expect(pieni()).toEqual([false, true, false]);
    expect(nota()).toBe('Oggi è riposo: segui Giorno OFF.Domani è riposo: Giorno OFF.');
  });

  it('il giorno prima di un allenamento lo annuncia', async () => {
    const { nota } = await monta({ oggi: '2026-12-27' });
    expect(nota()).toBe('Oggi è riposo: segui Giorno OFF.Domani ti alleni (Petto): Giorno ON.');
  });

  it('se oggi ci si e\' allenati senza programma, vale come allenamento', async () => {
    const { badge, nota } = await monta({ oggi: '2026-12-23', fatti: ['2026-12-23'] });
    expect(badge()).toEqual(['Oggi', '', '']);
    expect(nota()).toContain('Oggi ti sei allenato: segui Giorno ON.');
  });

  it('i piani scelti nel protocollo valgono piu\' dei nomi', async () => {
    const { badge } = await monta({ scelte: { allenamento: 'rif', riposo: 'on' } });
    expect(badge()).toEqual(['', '', 'Oggi']);
  });

  it('con "nessuno" per quel tipo di giorno la Dieta non consiglia niente', async () => {
    const { badge, nota, pulsante } = await monta({ oggi: '2026-12-23', scelte: { riposo: null } });
    expect(badge()).toEqual(['', '', '']);
    expect(nota()).toBeNull();
    expect(pulsante()).toBeNull();
  });

  it('senza allenamenti in calendario il mese e\' di riposo: consiglia sempre il piano OFF', async () => {
    const { badge, pieni } = await monta({ piano: {} });
    expect(badge()).toEqual(['', 'Oggi', '']);
    expect(pieni()).toEqual([false, true, false]);
  });

  it('lo dice, e invita a scegliere i giorni in cui ci si allena, nominando il piano che si seguira\'', async () => {
    const { nota, pulsante } = await monta({ piano: {} });
    expect(nota()).toBe('Questo mese non ha allenamenti in calendario: segui Giorno OFF.Scegli nel calendario i giorni in cui ti alleni: qui vedrai quando seguire Giorno ON.');
    expect(pulsante()!.textContent!.trim()).toBe('Apri il calendario');
  });

  it('senza calendario conta solo il calendario: nemmeno una seduta salvata oggi cambia il piano', async () => {
    const { badge } = await monta({ piano: {}, fatti: ['2026-12-21'] });
    expect(badge()).toEqual(['', 'Oggi', '']);
  });

  it('senza calendario, se il riposo e\' "nessuno" non consiglia niente', async () => {
    const { badge, nota, pulsante } = await monta({ piano: {}, scelte: { riposo: null } });
    expect(badge()).toEqual(['', '', '']);
    expect(nota()).toBeNull();
    expect(pulsante()).toBeNull();
  });

  it('senza calendario e senza un piano che si chiami OFF o scelto, non c\'e\' niente da consigliare', async () => {
    const { badge, nota, pulsante } = await monta({ piano: {}, diet: [{ id: 'a', name: 'Piano 1', meals: [pasto('m1')] }, { id: 'b', name: 'Piano 2', meals: [pasto('m2')] }] });
    expect(badge()).toEqual(['', '']);
    expect(nota()).toBeNull();
    expect(pulsante()).toBeNull();
  });

  it('senza un piano per l\'allenamento l\'invito non lo nomina', async () => {
    const { nota } = await monta({ piano: {}, scelte: { allenamento: null } });
    expect(nota()).toContain('qui vedrai quando seguire il piano dell\'allenamento.');
  });

  it('con il mese pianificato l\'invito non c\'e\'', async () => {
    const { nota } = await monta();
    expect(nota()).not.toContain('Scegli nel calendario');
  });

  it('domani in un mese non pianificato: niente riga su domani', async () => {
    const { nota } = await monta({ oggi: '2026-12-31', piano: { '2026-12-31': 'd1' } });
    expect(nota()).toBe('Oggi ti alleni (Petto): segui Giorno ON.');
  });

  it('un allenamento che la scheda non ha piu\' si dice "allenamento"', async () => {
    const { nota } = await monta({ piano: { '2026-12-21': 'day9' } });
    expect(nota()).toContain('Oggi ti alleni (allenamento): segui Giorno ON.');
  });

  it('con la dieta ciclica il calendario non conta: il piano va in fila', async () => {
    const { badge, nota, pulsante } = await monta({ ciclo: { tipo: 'ciclica', inizio: '2026-12-20' }, scelte: { allenamento: 'rif' } });
    expect(badge()).toEqual(['', 'Oggi', '']);
    expect(nota()).toBeNull();
    expect(pulsante()).toBeNull();
  });

  it('"Apri il calendario" apre il foglio', async () => {
    const { fixture, pulsante } = await monta();
    expect(fixture.componentInstance.foglioAperto()).toBe(false);
    pulsante()!.click();
    expect(fixture.componentInstance.foglioAperto()).toBe(true);
  });
});
