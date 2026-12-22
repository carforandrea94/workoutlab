import { Injectable, inject, signal } from '@angular/core';
import { AppStateService } from './app-state.service';
import { Calendario, Modifiche, applica, indietro, normalizzaCalendario } from '../core/utils/calendario.util';

/** L'ultima modifica fatta, per poterla annullare: la riga "Mer 23 -> Giorno 2 · Annulla" del foglio. */
export interface UltimaModifica {
  /** Cosa e' cambiato, scritto per chi legge. */
  etichetta: string;
  /** Com'erano quelle date prima: riapplicate, tolgono la modifica. */
  prima: Modifiche;
}

/** Il campo del documento di stato dove sta il calendario. */
const CAMPO = 'calendario';

/**
 * Il calendario degli allenamenti, in memoria e su Firestore (vedi calendario.util
 * per cosa contiene).
 *
 * Ogni modifica si vede subito e si scrive subito: l'utente fissa e cambia i
 * giorni un po' alla volta nell'arco del mese, e un "Salva" in fondo sarebbe un
 * passo in piu' che si dimentica. Se la scrittura fallisce il calendario torna
 * com'era, e AppStateService lo ha gia' detto con un avviso: meglio un giorno
 * che non cambia che uno che sembra cambiato e non lo e'.
 */
@Injectable({ providedIn: 'root' })
export class CalendarioService {
  private readonly appState = inject(AppStateService);

  /** Data -> giorno della scheda. Un signal: chi lo legge si ridisegna quando cambia. */
  readonly piano = signal<Calendario>({});
  /** Il calendario e' stato letto almeno una volta. */
  readonly caricato = signal(false);
  /** L'ultima modifica, finche' non se ne fa un'altra o la si annulla. */
  readonly ultima = signal<UltimaModifica | null>(null);

  private inFlight: Promise<void> | null = null;

  /**
   * Legge il calendario, una volta sola. Mai in errore: se la lettura fallisce il
   * calendario resta vuoto, e si riprova alla prossima chiamata.
   */
  carica(): Promise<void> {
    if (this.caricato()) return Promise.resolve();
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.appState.load()
      .then(stato => {
        // Se nel frattempo si e' modificato qualcosa, vale quello: la lettura e' piu' vecchia.
        if (!this.caricato()) this.piano.set({ ...normalizzaCalendario(stato.calendario), ...this.piano() });
        this.caricato.set(true);
      })
      .catch(e => { console.error('Lettura del calendario fallita:', e); })
      .finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  /**
   * Cambia questi giorni: subito a schermo, poi in una scrittura sola. Il
   * risultato e' false se la scrittura e' fallita (e il calendario e' tornato
   * com'era).
   */
  async modifica(modifiche: Modifiche, etichetta: string): Promise<boolean> {
    if (Object.keys(modifiche).length === 0) return true;
    const prima = indietro(this.piano(), modifiche);
    const memoria: UltimaModifica = { etichetta, prima };
    this.piano.set(applica(this.piano(), modifiche));
    this.ultima.set(memoria);
    try {
      await this.appState.patchFields(this.scrittura(modifiche));
      return true;
    } catch {
      this.piano.set(applica(this.piano(), prima));
      if (this.ultima() === memoria) this.ultima.set(null);
      return false;
    }
  }

  /** Toglie l'ultima modifica, rimettendo le date com'erano. */
  async annulla(): Promise<boolean> {
    const u = this.ultima();
    if (!u) return true;
    this.ultima.set(null);
    const modifiche = u.prima;
    const prima = indietro(this.piano(), modifiche);
    this.piano.set(applica(this.piano(), modifiche));
    try {
      await this.appState.patchFields(this.scrittura(modifiche));
      return true;
    } catch {
      this.piano.set(applica(this.piano(), prima));
      this.ultima.set(u);
      return false;
    }
  }

  /** Le modifiche come campi del documento: una data per campo, null dove si toglie. */
  private scrittura(modifiche: Modifiche): Record<string, string | null> {
    const campi: Record<string, string | null> = {};
    for (const [data, dayId] of Object.entries(modifiche)) campi[`${CAMPO}.${data}`] = dayId;
    return campi;
  }
}
