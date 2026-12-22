import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { IonModal } from '@ionic/angular';
import { CalendarioService } from '../../services/calendario.service';
import { DietDataService } from '../../services/diet-data.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';
import { WorkoutDataService } from '../../services/workout-data.service';
import { GiornoService } from '../../core/giorno.service';
import {
  StatoGiorno, dai, daiAColonna, giorniDelMese, meseDi, meseVicino, nomeMeseConAnno
} from '../../core/utils/calendario.util';

const GIORNI_BREVI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const GIORNI_LUNGHI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

export interface CasellaFoglio {
  data: string;
  numero: number;
  stato: StatoGiorno;
  /** "G2": quale allenamento, o "•" se ci si e' allenati senza programma. */
  tag: string;
  modificabile: boolean;
  /** Il giorno che l'ultima modifica ha appena toccato. */
  appenaCambiato: boolean;
  aria: string;
}

export interface ScelteDelPennello {
  /** L'allenamento da assegnare, o null per il riposo. */
  dayId: string | null;
  testo: string;
  scelto: boolean;
}

/**
 * Il calendario degli allenamenti, a mezzo foglio: si fissano e si cambiano i
 * giorni del mese un po' alla volta, col pennello. Si sceglie cosa assegnare
 * (riposo o uno degli allenamenti della scheda) e si toccano i giorni; toccando
 * "Lun", "Mar"... si riempie tutta la colonna da oggi in avanti. Ogni tocco vale
 * subito, e l'ultimo si annulla: non c'e' un "Salva" da ricordarsi.
 * Il passato non si cambia: e' storia, e lo racconta com'e' andata.
 */
@Component({
  selector: 'app-foglio-calendario',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonModal],
  templateUrl: './foglio-calendario.component.html'
})
export class FoglioCalendarioComponent {
  readonly aperto = input(false);
  readonly chiudi = output<void>();

  protected readonly calendario = inject(CalendarioService);
  private readonly workoutData = inject(WorkoutDataService);
  private readonly weekly = inject(WeeklyProgressService);
  private readonly dietData = inject(DietDataService);
  private readonly giorno = inject(GiornoService);

  /** Il mese che si vede: "2026-12". */
  readonly mese = signal(meseDi(this.giorno.oggi()));
  /** Cosa assegna il pennello: l'id di un allenamento, o null per il riposo. */
  readonly pennello = signal<string | null>(null);
  /** I giorni della scheda si leggono da un servizio che non e' un signal: si rileggono a ogni apertura. */
  private readonly versione = signal(0);
  /** L'ultimo giorno toccato, per segnarlo. */
  private readonly toccato = signal<string[]>([]);

  readonly colonne = GIORNI_BREVI.map((t, i) => ({ testo: t, aria: `Assegna a ogni ${GIORNI_LUNGHI[i].toLowerCase()} da oggi` }));

  readonly titolo = computed(() => nomeMeseConAnno(this.mese()));

  /** Le date in cui c'e' stata una seduta salvata: i giorni "fatti". */
  private readonly fatti = computed(() => new Set(this.weekly.sedute().map(s => s.date)));

  readonly caselle = computed<(CasellaFoglio | null)[]>(() => {
    this.versione();
    const toccati = this.toccato();
    return giorniDelMese(this.mese(), this.giorno.oggi(), this.calendario.piano(), this.fatti()).map(g => {
      if (!g) return null;
      const sigla = g.dayId ? this.sigla(g.dayId) : g.stato === 'fatto' ? '•' : '';
      return {
        data: g.data, numero: g.numero, stato: g.stato, tag: sigla, modificabile: g.modificabile,
        appenaCambiato: toccati.includes(g.data),
        aria: this.descrizione(g.data, g.numero, g.stato, g.dayId)
      };
    });
  });

  /** Riposo e, per ognuno degli allenamenti della scheda, "G1", "G2"... */
  readonly scelte = computed<ScelteDelPennello[]>(() => {
    this.versione();
    const attuale = this.pennello();
    return [
      { dayId: null, testo: 'Riposo', scelto: attuale === null },
      ...this.workoutData.days.map((d, i) => ({ dayId: d.id, testo: `G${i + 1}`, scelto: attuale === d.id }))
    ];
  });

  /** "Giorno 2 · 5 esercizi", o "Riposo": cosa sta assegnando il pennello. */
  readonly descrizionePennello = computed(() => {
    this.versione();
    const id = this.pennello();
    if (id === null) return 'Riposo';
    const d = this.workoutData.days.find(x => x.id === id);
    return d ? `${d.label} · ${d.ex.length} ${d.ex.length === 1 ? 'esercizio' : 'esercizi'}` : 'Allenamento';
  });

  /** Ogni volta che si apre il foglio parte dal mese di oggi, con il primo allenamento in mano. */
  preparaFoglio(): void {
    this.versione.update(v => v + 1);
    this.mese.set(meseDi(this.giorno.oggi()));
    const giorni = this.workoutData.days;
    this.pennello.set(giorni.length > 0 ? giorni[0].id : null);
    this.toccato.set([]);
    void this.calendario.carica();
    // Senza le sedute non si saprebbe quali giorni sono fatti.
    if (!this.weekly.caricato) void this.weekly.refresh();
  }

  precedente(): void { this.mese.update(m => meseVicino(m, -1)); }
  successivo(): void { this.mese.update(m => meseVicino(m, 1)); }

  scegli(dayId: string | null): void {
    this.pennello.set(dayId);
  }

  /** Un giorno: se ha gia' quello che il pennello assegna, toccarlo lo toglie. */
  tocca(c: CasellaFoglio): void {
    if (!c.modificabile) return;
    const oggi = this.giorno.oggi();
    const piano = this.calendario.piano();
    const pennello = this.pennello();
    let modifiche = dai(piano, c.data, pennello, oggi);
    let nuovo = pennello;
    if (pennello !== null && Object.keys(modifiche).length === 0) {
      modifiche = dai(piano, c.data, null, oggi);
      nuovo = null;
    }
    if (Object.keys(modifiche).length === 0) return;
    this.toccato.set([c.data]);
    void this.calendario.modifica(modifiche, `${this.nomeGiorno(c.data)} → ${this.nome(nuovo)}${this.dieta(nuovo)}`);
  }

  /** Un'intestazione di colonna: tutti quei giorni della settimana, da oggi a fine mese. */
  riempiColonna(colonna: number): void {
    const pennello = this.pennello();
    const modifiche = daiAColonna(this.calendario.piano(), this.mese(), colonna, pennello, this.giorno.oggi());
    const date = Object.keys(modifiche);
    if (date.length === 0) return;
    this.toccato.set(date);
    const quanti = date.length === 1 ? '1 giorno' : `${date.length} giorni`;
    void this.calendario.modifica(modifiche, `${GIORNI_LUNGHI[colonna]} → ${this.nome(pennello)} · ${quanti}${this.dieta(pennello)}`);
  }

  annulla(): void {
    this.toccato.set([]);
    void this.calendario.annulla();
  }

  trackCasella(i: number, c: CasellaFoglio | null): string {
    return c ? c.data : `vuota-${i}`;
  }

  // ---- Come si dicono le cose ----

  /** "G2" per l'allenamento con quell'id, "G?" se la scheda non lo ha piu'. */
  private sigla(dayId: string): string {
    const i = this.workoutData.days.findIndex(d => d.id === dayId);
    return i >= 0 ? `G${i + 1}` : 'G?';
  }

  /** "Giorno 2" (o il nome che gli ha dato il coach), o "Riposo". */
  private nome(dayId: string | null): string {
    if (dayId === null) return 'Riposo';
    return this.workoutData.days.find(d => d.id === dayId)?.label ?? 'Allenamento';
  }

  /** "Mer 23". */
  private nomeGiorno(data: string): string {
    const i = (new Date(data + 'T00:00:00').getDay() + 6) % 7;
    return `${GIORNI_BREVI[i]} ${Number(data.slice(8))}`;
  }

  /**
   * " · dieta Giorno ON": cosa cambia nella dieta. Solo nell'ON/OFF e solo se per
   * quel tipo di giorno c'e' un piano: la ciclica non dipende dall'allenamento.
   */
  private dieta(dayId: string | null): string {
    const piano = this.dietData.pianoPer(dayId === null ? 'riposo' : 'allenamento');
    return piano ? ` · dieta ${piano.name}` : '';
  }

  private descrizione(data: string, numero: number, stato: StatoGiorno, dayId: string | null): string {
    const i = (new Date(data + 'T00:00:00').getDay() + 6) % 7;
    const base = `${GIORNI_LUNGHI[i]} ${numero}`;
    switch (stato) {
      case 'fatto': return `${base}, fatto${dayId ? ', ' + this.nome(dayId) : ''}`;
      case 'oggi': return `${base}, oggi, ${this.nome(dayId)}`;
      case 'saltato': return `${base}, saltato, ${this.nome(dayId)}`;
      case 'in-programma': return `${base}, ${this.nome(dayId)}`;
      default: return `${base}, riposo`;
    }
  }
}
