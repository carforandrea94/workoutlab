import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

import { WorkoutDataService } from '../../services/workout-data.service';
import { WorkoutStateService } from '../../services/workout-state.service';
import { AppStateService } from '../../services/app-state.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';
import { WorkoutSessionStateService } from '../../services/workout-session-state.service';
import { IONIC_PAGE, IONIC_LINKS } from '../../core/ionic-page';
import { IONIC_LIST } from '../../core/ionic-list';
import { NavController, IonAvatar, IonBadge, IonButton, IonLabel, IonListHeader, IonNote, IonProgressBar } from '@ionic/angular';
import { IconaComponent } from '../../components/icona/icona.component';
import { Costanza, ProgrammaCostanza, SETTIMANE_IN_VISTA, SETTIMANE_PROGRAMMA_IN_VISTA, costanza } from '../../core/utils/costanza.util';
import { GiornoService } from '../../core/giorno.service';
import { InvitoPrimoAvvioComponent } from '../../components/invito-primo-avvio/invito-primo-avvio.component';
import { FoglioCalendarioComponent } from '../../components/foglio-calendario/foglio-calendario.component';
import { CalendarioService } from '../../services/calendario.service';
import { StatoGiorno, giorniDelMese, meseDi, nomeMese, pianificato, riepilogoDelMese } from '../../core/utils/calendario.util';

@Component({
  selector: 'app-scheda-list',
  standalone: true,
  imports: [
    IonButton, IonAvatar, IonBadge, IonLabel, IonListHeader, IonNote, IonProgressBar,
    ...IONIC_LIST, ...IONIC_PAGE, ...IONIC_LINKS, CommonModule, IconaComponent, InvitoPrimoAvvioComponent, FoglioCalendarioComponent
  ],
  templateUrl: './scheda-list.component.html'
})
export class SchedaListComponent implements OnInit {

  // Un signal: la pagina e' zoneless, e un campo cambiato da una promise non
  // avvisa nessuno - la lista restava senza "bozza" finche' qualcos'altro non
  // la ridisegnava.
  private draftDayIds = signal<ReadonlySet<string>>(new Set());
  /** Il giorno di oggi: a mezzanotte cambia, e la pagina con lui (vedi GiornoService). */
  private readonly giorno = inject(GiornoService);
  private readonly calendario = inject(CalendarioService);

  /** Il foglio del calendario e' aperto. */
  readonly foglioAperto = signal(false);

  constructor(
    public workoutData: WorkoutDataService,
    public state: WorkoutStateService,
    private nav: NavController,
    private appState: AppStateService,
    public weekly: WeeklyProgressService,
    private sessionState: WorkoutSessionStateService
  ) {
  }

  /** Ionic tiene viva la pagina nella pila: tornandoci ngOnInit non riparte, e i dati possono essere cambiati altrove (salvataggi, eliminazioni). */
  private primoIngresso = true;
  ionViewWillEnter(): void {
    if (!this.primoIngresso) this.refresh();
    this.primoIngresso = false;
  }

  ngOnInit(): void {
    this.refresh();
    void this.calendario.carica();
  }

  private refresh(): void {
    // Le spunte vivono nel servizio: se la pagina viene ricreata (ritorno sulla
    // scheda, rinnovo del token) quelle gia' calcolate restano a schermo mentre
    // la rilettura e' in corso, invece di sparire e ricomparire.
    this.weekly.refresh();

    this.appState.load()
      .then(state => { this.draftDayIds.set(new Set(Object.keys(state.workoutDrafts ?? {}))); })
      // Le bozze sono contorno: se la lettura fallisce la lista resta usabile.
      .catch(e => console.error('Lettura delle bozze fallita:', e));
  }

  // Letti dal servizio a ogni giro e non copiati nel costruttore: Ionic tiene
  // viva questa pagina, e quando l'utente attiva un altro protocollo l'elenco
  // dei giorni cambia sotto di lei.
  get days() { return this.workoutData.days; }
  get weekPlan() { return this.workoutData.WEEK_PLAN; }
  get weeks(): number[] { return Array.from({ length: this.weekPlan.length }, (_, i) => i + 1); }

  /** Il nome che l'utente ha dato al protocollo attivo, se c'e'. */
  get titolo(): string {
    return this.workoutData.hasCustomProtocol ? (this.workoutData.protocolName || 'Scheda') : 'Scheda';
  }

  /** true se questo allenamento e' gia' stato fatto in questa settimana. */
  isDoneThisWeek(dayId: string): boolean {
    return this.weekly.isDone(dayId);
  }

  /** Letta dal servizio a ogni giro: se cambia settimana mentre l'app e'
   *  aperta, la pagina si aggiorna invece di restare al giorno dell'apertura. */
  get currentWeek(): number {
    return this.state.currentWeek;
  }

  goToDay(idx: number): void {
    this.nav.navigateForward(['/scheda/day', idx]);
  }

  getExCount(idx: number): number {
    return this.days[idx].ex.length;
  }

  /**
   * Quale allenamento tocca: il primo, nell'ordine del protocollo, che questa
   * settimana non e' ancora stato fatto (e nessuna sessione e' in corso: allora
   * il segno e' quello della sessione). La scheda non lega i giorni ai giorni
   * della settimana ("Giorno 2" non e' "martedi'"), quindi "oggi" non esiste:
   * esiste "il prossimo". Null quando sono tutti fatti.
   */
  get giornoProssimo(): number | null {
    // Con una sessione in corso il segno e' quello della sessione, non due.
    if (this.sessionState.activeSession()) return null;
    const i = this.days.findIndex(d => !this.weekly.isDone(d.id));
    return i >= 0 ? i : null;
  }

  /** La sessione in corso e' su questo giorno. */
  inCorso(dayId: string): boolean {
    return this.sessionState.isActiveForDay(dayId);
  }

  hasDraft(dayId: string): boolean {
    return this.draftDayIds().has(dayId);
  }

  // ---- Il mese ----
  //
  // Sotto la settimana del programma, il mese di oggi: un puntino per giorno
  // (fatto, in programma, saltato, riposo), e un tocco apre il calendario per
  // fissare e cambiare i giorni. Quando il mese e' pianificato i puntini dicono
  // gia' com'e' andata, e la riga delle settimane di fila non serve piu'.

  /** Il mese di oggi, "2026-12": a mezzanotte dell'ultimo giorno passa da solo al successivo. */
  readonly mese = computed(() => meseDi(this.giorno.oggi()));
  readonly nomeMese = computed(() => nomeMese(this.mese()));

  /** Le date con una seduta salvata. */
  private readonly fatti = computed(() => new Set(this.weekly.sedute().map(s => s.date)));

  /** Un punto per giorno, a righe di sette dal lunedi'; null dove la riga comincia prima del primo. */
  readonly puntiMese = computed<({ stato: StatoGiorno; oggi: boolean } | null)[]>(() =>
    giorniDelMese(this.mese(), this.giorno.oggi(), this.calendario.piano(), this.fatti()).map(g => g ? { stato: g.stato, oggi: g.oggi } : null));

  /** "10 fatti su 18", o l'invito a scegliere i giorni. */
  readonly sottotitoloMese = computed(() => {
    const piano = this.calendario.piano(), mese = this.mese();
    if (!pianificato(piano, mese)) return 'Scegli i giorni in cui ti alleni';
    const r = riepilogoDelMese(piano, mese, this.fatti());
    return `${r.fatti} ${r.fatti === 1 ? 'fatto' : 'fatti'} su ${r.programmati}`;
  });

  /**
   * "Oggi: Petto e tricipiti" o "Oggi: riposo", su una riga sua: il nome di un
   * allenamento e' lungo, e in coda alla riga dei fatti andava a capo in tre pezzi
   * accanto ai puntini. Niente se il mese non e' pianificato o se oggi ci si e' gia' allenati.
   */
  readonly oggiMese = computed<string | null>(() => {
    const piano = this.calendario.piano(), oggi = this.giorno.oggi();
    if (!pianificato(piano, this.mese()) || this.fatti().has(oggi)) return null;
    const dayId = piano[oggi];
    return dayId ? `Oggi: ${this.days.find(d => d.id === dayId)?.label ?? 'allenamento'}` : 'Oggi: riposo';
  });

  perPosto(i: number): number {
    return i;
  }

  // ---- Le settimane di fila ----
  //
  // Sotto la settimana del programma, la costanza: una casella per ogni
  // settimana del programma attuale, riempita in proporzione agli allenamenti
  // fatti, e quante settimane complete di fila (vedi costanza.util). Conta solo
  // dal via del programma: i giorni di un programma nuovo hanno gli stessi id
  // di quello vecchio, e le sue settimane non sono le sue. La riga non ripete i
  // conti (quanti allenamenti su quanti): resta solo quanti ne mancano per
  // completare questa settimana, e solo se si fa ancora in tempo. Mai cosa si
  // e' perso: una fila spezzata riparte senza commenti.

  /** Letta a ogni giro: le sedute arrivano dal servizio, e la settimana cambia da sola il lunedi'. */
  get costanza(): Costanza | null {
    // Con il mese pianificato i puntini dicono gia' com'e' andata: la riga sarebbe un doppione.
    if (pianificato(this.calendario.piano(), this.mese())) return null;
    const inizio = this.workoutData.DEFAULT_PROGRAM_START;
    const settimane = this.weekPlan.length;
    const programma: ProgrammaCostanza | undefined = /^\d{4}-\d{2}-\d{2}$/.test(inizio ?? '') && settimane > 0 ? { inizio, settimane } : undefined;
    const c = costanza(
      this.weekly.sedute(), this.days.length, this.giorno.oggi(),
      programma ? SETTIMANE_PROGRAMMA_IN_VISTA : SETTIMANE_IN_VISTA, programma
    );
    // Senza una fila e con una casella sola non c'e' niente da dire: la riga
    // sarebbe un titolo e basta.
    return c && (c.fila > 0 || c.settimane.length > 1) ? c : null;
  }

  titoloCostanza(c: Costanza): string {
    if (c.fila === 0) return 'Costanza';
    return c.fila === 1 ? '1 settimana completa' : `${c.fila} settimane di fila`;
  }

  /**
   * Quanti allenamenti mancano per allungare la fila, o '' se non c'e' niente da
   * aggiungere al titolo e alle caselle. Breve di proposito: piu' lunga va a
   * capo e la riga raddoppia.
   */
  fraseCostanza(c: Costanza): string {
    if (c.fila === 0 || c.mancano === 0 || c.mancano > c.giorniRimasti) return '';
    return `Ancora ${c.mancano} ${c.mancano === 1 ? 'allenamento' : 'allenamenti'}`;
  }

  /** Quanto della casella si riempie: gli allenamenti fatti sui previsti, da 0 a 1. */
  pieno(s: { fatti: number }, c: Costanza): number {
    return Math.min(1, s.fatti / c.previsti);
  }

  perLunedi(_: number, s: { lunedi: string }): string {
    return s.lunedi;
  }

  /** Per lo screen reader le caselle sono una frase sola. */
  etichettaSettimane(c: Costanza): string {
    const complete = c.settimane.filter(s => s.completa).length;
    const questa = c.settimane.find(s => s.inCorso);
    return `Costanza: ${complete} su ${c.settimane.length} settimane complete`
      + (questa ? `, questa settimana ${questa.fatti} su ${c.previsti} allenamenti` : '');
  }

  /** Quanto del programma e' passato, per la barra: la settimana in corso conta. */
  get avanzamento(): number {
    const n = this.weekPlan.length;
    return n > 0 ? Math.min(1, Math.max(0, this.currentWeek / n)) : 0;
  }

  /** Sotto la settimana: lo schema di oggi e, se c'e', il metodo ("4×10 rip. · Wave"). */
  get sottotitoloSettimana(): string {
    return [this.getWaveInfo(), this.metodo].filter(Boolean).join(' · ');
  }

  getWaveInfo(): string {
    // La settimana ora e' calcolata da oggi e non piu' fotografata all'avvio:
    // se il piano avesse meno settimane del tetto, l'indice cadrebbe fuori.
    const wp = this.workoutData.WEEK_PLAN[this.currentWeek - 1];
    return wp ? `${wp.sets}×${wp.reps} rip.` : '';
  }

  /**
   * Il metodo di progressione, se c'e': la riga sotto la settimana diceva sempre
   * "WAVE LOADING", anche con un protocollo a serie fisse. Ora lo dice solo chi
   * ha almeno un esercizio a onda.
   */
  get metodo(): string | null {
    return this.days.some(d => d.ex.some(e => e.scheme === 'wave')) ? 'Wave' : null;
  }

  get todayWeekday(): string {
    const raw = new Date(this.giorno.oggi() + 'T00:00:00').toLocaleDateString('it-IT', { weekday: 'long' });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }
}
