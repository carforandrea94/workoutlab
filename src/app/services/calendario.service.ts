import { Injectable, inject, signal } from '@angular/core';
import { AppStateService } from './app-state.service';
import { Calendario, Modifiche, applica, indietro, normalizzaCalendario } from '../core/utils/calendario.util';

/** Il campo del documento di stato dove sta il calendario. */
const CAMPO = 'calendario';

/**
 * Il calendario degli allenamenti, in memoria e su Firestore (vedi calendario.util
 * per cosa contiene).
 *
 * Le modifiche si decidono nel foglio, un po' alla volta, e si salvano insieme:
 * qui arrivano gia' decise e si scrivono in una scrittura sola. Se la scrittura
 * fallisce il calendario torna com'era, e AppStateService lo ha gia' detto con un
 * avviso: meglio un giorno che non cambia che uno che sembra cambiato e non lo e'.
 */
@Injectable({ providedIn: 'root' })
export class CalendarioService {
  private readonly appState = inject(AppStateService);

  /** Data -> giorno della scheda. Un signal: chi lo legge si ridisegna quando cambia. */
  readonly piano = signal<Calendario>({});
  /** Il calendario e' stato letto almeno una volta. */
  readonly caricato = signal(false);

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
  async modifica(modifiche: Modifiche): Promise<boolean> {
    if (Object.keys(modifiche).length === 0) return true;
    const prima = indietro(this.piano(), modifiche);
    this.piano.set(applica(this.piano(), modifiche));
    try {
      await this.appState.patchFields(this.scrittura(modifiche));
      return true;
    } catch {
      this.piano.set(applica(this.piano(), prima));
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
