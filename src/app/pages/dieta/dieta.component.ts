import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

import { DietDataService } from '../../services/diet-data.service';
import { WorkoutDataService } from '../../services/workout-data.service';
import { InvitoPrimoAvvioComponent } from '../../components/invito-primo-avvio/invito-primo-avvio.component';
import { AppStateService } from '../../services/app-state.service';
import { GiornoService } from '../../core/giorno.service';
import { DietPlan } from '../../models/diet.model';
import { PosizioneCiclo, pianiOnOff, posizioneNelCiclo } from '../../core/utils/dieta-ciclo.util';
import { domaniDi, tipoDelGiorno } from '../../core/utils/calendario.util';
import { CalendarioService } from '../../services/calendario.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';
import { FoglioCalendarioComponent } from '../../components/foglio-calendario/foglio-calendario.component';
import { dataEstesa } from '../../core/utils/date.util';
import { IONIC_PAGE, IONIC_LINKS } from '../../core/ionic-page';
import { IONIC_LIST } from '../../core/ionic-list';
import { NavController, IonAvatar, IonBadge, IonButton, IonLabel, IonListHeader } from '@ionic/angular';
import { IconaComponent } from '../../components/icona/icona.component';

interface DietPlanCard {
  plan: DietPlan;
  itemCount: number;
}

/** Nell'ON/OFF, quale piano seguire oggi e perche': lo dice il calendario degli allenamenti. */
export interface ConsiglioDieta {
  pianoId: string;
  /** La frase si legge in tre pezzi: il nome del piano va in grassetto. */
  oggiA: string;
  piano: string;
  oggiB: string;
  /** "Domani e' riposo: Giorno OFF.", o null se non si sa. */
  domani: string | null;
  /** Il mese non ha allenamenti in calendario: l'invito a sceglierli. */
  invito: string | null;
}

@Component({
  selector: 'app-dieta',
  standalone: true,
  imports: [IonButton, IonAvatar, IonBadge, IonLabel, IonListHeader, ...IONIC_LIST, ...IONIC_PAGE, ...IONIC_LINKS, CommonModule, IconaComponent, InvitoPrimoAvvioComponent, FoglioCalendarioComponent],
  templateUrl: './dieta.component.html'
})
export class DietaComponent implements OnInit {
  cards: DietPlanCard[] = [];

  private readonly giorno = inject(GiornoService);
  private readonly calendario = inject(CalendarioService);
  private readonly weekly = inject(WeeklyProgressService);
  /** Il foglio del calendario e' aperto. */
  readonly foglioAperto = signal(false);
  /**
   * I pasti segnati del giorno salvato, col suo giorno. E' un signal perche'
   * arriva da una lettura asincrona: un campo semplice cambiato dopo un await non
   * farebbe ridisegnare la pagina (l'app non usa zone.js).
   */
  private readonly segnati = signal<{ date: string; done: Record<string, boolean> } | null>(null);
  /**
   * I pasti segnati come fatti oggi (id del pasto -> fatto): quelli salvati, se
   * sono di oggi. A mezzanotte tornano vuoti da soli, anche a pagina aperta.
   */
  private readonly fattiOggi = computed(() => {
    const s = this.segnati();
    return s && s.date === this.giorno.oggi() ? s.done : {};
  });

  constructor(
    public dietData: DietDataService,
    public workoutData: WorkoutDataService,
    private nav: NavController,
    private appState: AppStateService
  ) {}

  ngOnInit(): void {
    this.buildCards();
    void this.caricaFatti();
    void this.calendario.carica();
    void this.weekly.refresh();
  }

  /** Pagina viva nella pila: il protocollo attivo puo' essere cambiato dai Protocolli, e dal dettaglio si possono aver segnato dei pasti. */
  ionViewWillEnter(): void {
    this.buildCards();
    void this.caricaFatti();
    // Le sedute dicono se oggi ci si e' allenati, anche fuori programma.
    void this.weekly.refresh();
  }

  private async caricaFatti(): Promise<void> {
    try {
      const stato = await this.appState.load();
      const c = stato.mealsCompletion;
      this.segnati.set(c ? { date: c.date, done: { ...c.done } } : null);
    } catch {
      // Senza lo stato la card resta senza avanzamento, non senza piani.
      this.segnati.set(null);
    }
  }

  /** "2/4 pasti oggi": quanti pasti del piano sono segnati come fatti oggi. */
  pasti(card: DietPlanCard): string {
    const fatti = this.fattiOggi();
    const totali = card.plan.meals.length;
    const n = card.plan.meals.filter(m => fatti[m.id]).length;
    return `${n}/${totali} pasti oggi`;
  }

  private countItems(plan: DietPlan): number {
    return plan.meals.reduce((acc, meal) => {
      const inCombos = meal.combinations.reduce((a, c) =>
        a + (c.carb ? 1 : 0) + (c.protein ? 1 : 0) + (c.fat ? 1 : 0), 0);
      const inAlt = (['carb', 'protein', 'fat'] as const).reduce((a, cat) => a + meal.alternatives[cat].length, 0);
      return acc + inCombos + inAlt;
    }, 0);
  }

  private buildCards(): void {
    this.cards = this.dietData.diet.map(plan => ({ plan, itemCount: this.countItems(plan) }));
  }

  // --- La dieta ciclica (vedi dieta-ciclo.util) ---

  /** I piani vanno in fila col calendario. Con ON/OFF la pagina resta com'era: nessun piano "di oggi". */
  get ciclica(): boolean {
    return this.dietData.ciclo().tipo === 'ciclica';
  }

  /** Dove si e' nel ciclo oggi. Legge il giorno dal signal: a mezzanotte passa da solo al piano dopo. */
  posizione(): PosizioneCiclo | null {
    return posizioneNelCiclo(this.dietData.ciclo(), this.cards.length, this.giorno.oggi());
  }

  /** Il piano in posizione i e' quello di oggi. */
  diOggi(i: number): boolean {
    const p = this.posizione();
    return p?.stato === 'oggi' && p.indice === i;
  }

  /** "ciclo di 3 giorni", accanto all'intestazione. */
  get durataCiclo(): string {
    return `ciclo di ${this.cards.length} ${this.cards.length === 1 ? 'giorno' : 'giorni'}`;
  }

  // --- La dieta ON/OFF e il calendario degli allenamenti ---
  //
  // Nell'ON/OFF i piani sono alternative e il giorno lo sceglie chi mangia. Col
  // calendario l'app sa se oggi ci si allena: indica il piano dell'allenamento o
  // quello del riposo, come la ciclica indica il piano di oggi. Se il mese non ha
  // allenamenti in calendario indica sempre quello del riposo, e invita a sceglierli.

  /** Le date con una seduta salvata. */
  private fatti(): Set<string> {
    return new Set(this.weekly.sedute().map(s => s.date));
  }

  /** Il piano dell'allenamento e quello del riposo, scelti nel protocollo o letti dai nomi. */
  private pianiGiorni() {
    return pianiOnOff(this.cards.map(c => c.plan), this.dietData.scelte());
  }

  private nomeAllenamento(dayId: string | null): string {
    return this.workoutData.days.find(d => d.id === dayId)?.label ?? 'allenamento';
  }

  /** Quale piano seguire oggi, e perche'. Null nella ciclica o senza un piano per quel tipo di giorno. */
  consiglio(): ConsiglioDieta | null {
    if (this.ciclica || this.cards.length === 0) return null;
    const piano = this.calendario.piano(), oggi = this.giorno.oggi(), fatti = this.fatti();
    const t = tipoDelGiorno(piano, oggi, fatti);
    if (!t) return null;
    const piani = this.pianiGiorni();
    const nome = (tipo: 'allenamento' | 'riposo') => this.cards.find(c => c.plan.id === piani[tipo])?.plan.name ?? null;
    const pianoOggi = this.cards.find(c => c.plan.id === piani[t.tipo])?.plan;
    if (!pianoOggi) return null;
    const senzaCalendario = t.motivo === 'senza-calendario';
    const oggiA = t.motivo === 'in-programma' ? `Oggi ti alleni (${this.nomeAllenamento(t.dayId)}): segui `
      : t.motivo === 'fuori-programma' ? 'Oggi ti sei allenato: segui '
      : senzaCalendario ? 'Questo mese non ha allenamenti in calendario: segui '
      : 'Oggi è riposo: segui ';
    // Domani lo si dice solo se il calendario lo sa: un mese vuoto non sa niente di domani.
    const d = tipoDelGiorno(piano, domaniDi(oggi), fatti);
    const pianoDomani = d && d.motivo !== 'senza-calendario' ? nome(d.tipo) : null;
    const domani = d && pianoDomani
      ? (d.tipo === 'allenamento' ? `Domani ti alleni (${this.nomeAllenamento(d.dayId)}): ${pianoDomani}.` : `Domani è riposo: ${pianoDomani}.`)
      : null;
    const pianoAllenamento = nome('allenamento');
    const invito = senzaCalendario
      ? `Scegli nel calendario i giorni in cui ti alleni: qui vedrai quando seguire ${pianoAllenamento ?? 'il piano dell\'allenamento'}.`
      : null;
    return { pianoId: pianoOggi.id, oggiA, piano: pianoOggi.name, oggiB: '.', domani, invito };
  }

  /** Questo piano e' quello che il calendario consiglia oggi. */
  consigliato(card: DietPlanCard): boolean {
    return this.consiglio()?.pianoId === card.plan.id;
  }

  /** La riga sotto i piani: cosa tocca domani, quando comincia il ciclo, o cosa manca. */
  notaCiclo(): string | null {
    if (!this.ciclica || !this.cards.length) return null;
    const p = this.posizione();
    if (!p) return 'Manca il primo giorno del ciclo: si sceglie nel protocollo, nella Dieta del builder.';
    if (p.stato === 'non-iniziato') return `Il ciclo comincia ${dataEstesa(p.inizio)}, col primo piano.`;
    if (this.cards.length === 1) return null;
    const domani = this.cards[p.domani].plan.name;
    return p.domani === 0
      ? `Domani si riparte dal primo: ${domani}.`
      : `Domani tocca ${domani}.`;
  }

  get hasAnyDietData(): boolean {
    return this.cards.length > 0;
  }

  openCard(card: DietPlanCard): void {
    this.nav.navigateForward(['/dieta', card.plan.id]);
  }
}
