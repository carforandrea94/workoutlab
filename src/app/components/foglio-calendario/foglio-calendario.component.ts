import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { IonButton, IonModal } from '@ionic/angular';
import { CalendarioService } from '../../services/calendario.service';
import { ConfirmDialogService } from '../../services/confirm-dialog.service';
import { DietDataService } from '../../services/diet-data.service';
import { WeeklyProgressService } from '../../services/weekly-progress.service';
import { WorkoutDataService } from '../../services/workout-data.service';
import { GiornoService } from '../../core/giorno.service';
import {
  Modifiche, StatoGiorno, aggiornaBozza, applica, daiAMolti, giorniDelMese, giorniDellaColonna,
  meseDi, meseVicino, nomeMeseConAnno, valoreComune
} from '../../core/utils/calendario.util';
import { dataEstesa } from '../../core/utils/date.util';

const GIORNI_LUNGHI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
const GIORNI_BREVI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export interface CasellaFoglio {
  data: string;
  numero: number;
  stato: StatoGiorno;
  /** "G2", "•" se ci si e' allenati senza programma, "oggi" se e' oggi e non c'e' altro da dire. */
  tag: string;
  modificabile: boolean;
  oggi: boolean;
  /** Il giorno e' fra quelli scelti: sotto si vede cosa ha e si puo' cambiare. */
  scelto: boolean;
  aria: string;
}

export interface SceltaAllenamento {
  dayId: string;
  /** "G1", "G2"... */
  testo: string;
  /** E' l'allenamento che hanno i giorni scelti. */
  attiva: boolean;
}

export interface PannelloFoglio {
  titolo: string;
  /** Cosa hanno i giorni scelti: l'allenamento, "Riposo", o che non sono tutti uguali. */
  sotto: string;
  /** "Dieta: Giorno ON", se la dieta ON/OFF ha un piano per quel tipo di giorno. */
  dieta: string | null;
}

/**
 * Il calendario degli allenamenti, a mezzo foglio. Si sceglie un giorno (o, toccando
 * "Lun", "Mar"..., tutti quei giorni da oggi in avanti) e sotto si vede cosa ha: si
 * fissa l'allenamento, e toccando di nuovo lo stesso lo si toglie, perche' un giorno
 * senza allenamento e' di riposo. Si puo' farlo per quanti giorni si vuole e poi
 * salvare: finche' non si salva niente cambia, e uscire con modifiche chiede prima.
 * Il passato non si cambia: e' storia, e lo racconta com'e' andata.
 */
@Component({
  selector: 'app-foglio-calendario',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonModal, IonButton],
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
  private readonly conferma = inject(ConfirmDialogService);

  /** Il mese che si vede: "2026-12". */
  readonly mese = signal(meseDi(this.giorno.oggi()));
  /** Cosa si e' deciso e non e' ancora salvato: data -> allenamento (null: riposo). Solo quello che differisce dal salvato. */
  readonly bozza = signal<Modifiche>({});
  /** I giorni scelti, di cui sotto si vede e si cambia l'allenamento. */
  readonly selezione = signal<string[]>([]);
  /** Si sta salvando: il tasto e' spento. */
  readonly salvando = signal(false);
  /** I giorni della scheda si leggono da un servizio che non e' un signal: si rileggono a ogni apertura. */
  private readonly versione = signal(0);
  /** Chi chiude da solo (Salva, Annulla) ha gia' deciso: il foglio non deve richiederlo. */
  private consenti = false;

  readonly colonne = GIORNI_BREVI.map((t, i) => ({ testo: t, aria: `Scegli tutti i ${GIORNI_LUNGHI[i].toLowerCase()} da oggi` }));
  readonly titolo = computed(() => nomeMeseConAnno(this.mese()));

  /** Il calendario con le modifiche non ancora salvate. */
  private readonly effettivo = computed(() => applica(this.calendario.piano(), this.bozza()));

  /** Le date in cui c'e' stata una seduta salvata: i giorni "fatti". */
  private readonly fatti = computed(() => new Set(this.weekly.sedute().map(s => s.date)));

  readonly haModifiche = computed(() => Object.keys(this.bozza()).length > 0);
  readonly quanteModifiche = computed(() => Object.keys(this.bozza()).length);

  readonly caselle = computed<(CasellaFoglio | null)[]>(() => {
    this.versione();
    const scelti = new Set(this.selezione());
    return giorniDelMese(this.mese(), this.giorno.oggi(), this.effettivo(), this.fatti()).map(g => {
      if (!g) return null;
      const sigla = g.dayId ? this.sigla(g.dayId) : g.stato === 'fatto' ? '•' : g.oggi ? 'oggi' : '';
      return {
        data: g.data, numero: g.numero, stato: g.stato, tag: sigla, modificabile: g.modificabile, oggi: g.oggi,
        scelto: scelti.has(g.data), aria: this.descrizione(g.data, g.numero, g.stato, g.dayId, g.oggi, scelti.has(g.data))
      };
    });
  });

  /** Cosa hanno in comune i giorni scelti: un allenamento, null per il riposo, undefined se non sono uguali o non ce n'e'. */
  private readonly valore = computed(() => valoreComune(this.effettivo(), this.selezione()));

  /** Gli allenamenti della scheda, "G1", "G2"...: quello dei giorni scelti e' acceso. */
  readonly scelte = computed<SceltaAllenamento[]>(() => {
    this.versione();
    const v = this.valore();
    return this.workoutData.days.map((d, i) => ({ dayId: d.id, testo: `G${i + 1}`, attiva: v === d.id }));
  });

  /** Non c'e' niente da cambiare finche' non si sceglie un giorno. */
  readonly senzaSelezione = computed(() => this.selezione().length === 0);

  readonly pannello = computed<PannelloFoglio>(() => {
    this.versione();
    const date = this.selezione();
    if (date.length === 0) {
      return { titolo: 'Scegli un giorno', sotto: 'Tocca un giorno, o Lun, Mar… per tutti quei giorni da oggi.', dieta: null };
    }
    const v = this.valore();
    const titolo = date.length === 1
      ? this.maiuscola(dataEstesa(date[0]))
      : `${date.length} giorni scelti`;
    if (v === undefined) return { titolo, sotto: 'Non hanno tutti lo stesso allenamento: sceglierne uno lo dà a tutti.', dieta: null };
    return { titolo, sotto: this.nome(v), dieta: this.dieta(v) };
  });

  /** "2 giorni cambiati, da salvare". */
  readonly riepilogo = computed(() => {
    const n = this.quanteModifiche();
    return n === 0 ? '' : `${n} ${n === 1 ? 'giorno cambiato' : 'giorni cambiati'}, da salvare`;
  });

  /** Ogni volta che si apre il foglio parte pulito, sul mese di oggi. */
  preparaFoglio(): void {
    this.versione.update(v => v + 1);
    this.mese.set(meseDi(this.giorno.oggi()));
    this.bozza.set({});
    this.selezione.set([]);
    this.salvando.set(false);
    this.consenti = false;
    void this.calendario.carica();
    // Senza le sedute non si saprebbe quali giorni sono fatti.
    if (!this.weekly.caricato) void this.weekly.refresh();
  }

  precedente(): void { this.cambiaMese(-1); }
  successivo(): void { this.cambiaMese(1); }

  /** Cambiando mese i giorni scelti non si vedono piu': si lasciano, le modifiche restano. */
  private cambiaMese(passo: number): void {
    this.mese.update(m => meseVicino(m, passo));
    this.selezione.set([]);
  }

  /** Un giorno: si sceglie lui solo, e sotto si vede cosa ha. */
  tocca(c: CasellaFoglio): void {
    if (!c.modificabile) return;
    this.selezione.set([c.data]);
  }

  /** Un'intestazione di colonna: si scelgono tutti quei giorni della settimana, da oggi a fine mese. */
  scegliColonna(colonna: number): void {
    this.selezione.set(giorniDellaColonna(this.mese(), colonna, this.giorno.oggi()));
  }

  /**
   * Da' ai giorni scelti questo allenamento; se ce l'hanno gia' tutti lo toglie, e
   * tornano di riposo. Si decide nella bozza: si salva dopo.
   */
  assegna(dayId: string): void {
    const date = this.selezione();
    if (date.length === 0) return;
    const oggi = this.giorno.oggi(), cal = this.effettivo();
    const gliLoTolgo = this.valore() === dayId;
    const nuove = daiAMolti(cal, date, gliLoTolgo ? null : dayId, oggi);
    if (Object.keys(nuove).length === 0) return;
    this.bozza.set(aggiornaBozza(this.calendario.piano(), this.bozza(), nuove));
  }

  /** Scrive tutte le modifiche insieme e chiude. Se la scrittura fallisce il foglio resta com'e', con le modifiche. */
  async salva(): Promise<void> {
    if (!this.haModifiche() || this.salvando()) return;
    this.salvando.set(true);
    const ok = await this.calendario.modifica(this.bozza());
    this.salvando.set(false);
    if (!ok) return;
    this.bozza.set({});
    this.consenti = true;
    this.chiudi.emit();
  }

  /** Esce senza salvare; con modifiche chiede prima. */
  async annulla(): Promise<void> {
    if (await this.puoChiudere()) {
      this.consenti = true;
      this.chiudi.emit();
    }
  }

  /**
   * Chiudere il foglio (tasto, sfondo o trascinandolo): con modifiche non salvate
   * chiede se scartarle, o si perderebbe per un gesto.
   */
  puoChiudere = async (): Promise<boolean> => {
    if (this.consenti || !this.haModifiche()) return true;
    return this.conferma.confirm('Scartare le modifiche al calendario?', { confirmLabel: 'Scarta', cancelLabel: 'Continua a modificare' });
  };

  /**
   * Il foglio si e' chiuso (trascinato, sfondo, o per ordine di chi lo apre). Se
   * l'ordine e' venuto da qui chi lo apre lo sa gia': dirlo due volte non serve.
   */
  allaChiusura(): void {
    if (this.aperto()) this.chiudi.emit();
  }

  trackCasella(i: number, c: CasellaFoglio | null): string {
    return c ? c.data : `vuota-${i}`;
  }

  // ---- Come si dicono le cose ----

  private maiuscola(s: string): string {
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /** "G2" per l'allenamento con quell'id, "G?" se la scheda non lo ha piu'. */
  private sigla(dayId: string): string {
    const i = this.workoutData.days.findIndex(d => d.id === dayId);
    return i >= 0 ? `G${i + 1}` : 'G?';
  }

  /** "G2 · B - Dorso a V · 7 esercizi", o "Riposo". */
  private nome(dayId: string | null): string {
    if (dayId === null) return 'Riposo';
    const d = this.workoutData.days.find(x => x.id === dayId);
    if (!d) return 'Allenamento';
    const n = d.ex.length;
    return `${this.sigla(dayId)} · ${d.label} · ${n} ${n === 1 ? 'esercizio' : 'esercizi'}`;
  }

  /** "Dieta: Giorno ON": solo nell'ON/OFF e solo se per quel tipo di giorno c'e' un piano. */
  private dieta(dayId: string | null): string | null {
    const piano = this.dietData.pianoPer(dayId === null ? 'riposo' : 'allenamento');
    return piano ? `Dieta: ${piano.name}` : null;
  }

  private descrizione(data: string, numero: number, stato: StatoGiorno, dayId: string | null, oggi: boolean, scelto: boolean): string {
    const i = (new Date(data + 'T00:00:00').getDay() + 6) % 7;
    const base = `${GIORNI_LUNGHI[i]} ${numero}${oggi ? ', oggi' : ''}`;
    const nomeAll = dayId ? (this.workoutData.days.find(d => d.id === dayId)?.label ?? 'allenamento') : null;
    const cosa = stato === 'fatto' ? `fatto${nomeAll ? ', ' + nomeAll : ''}`
      : stato === 'saltato' ? `saltato, ${nomeAll}`
      : nomeAll ?? 'riposo';
    return `${base}, ${cosa}${scelto ? ', scelto' : ''}`;
  }
}
