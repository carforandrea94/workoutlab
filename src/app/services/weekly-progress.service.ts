import { Injectable, signal } from '@angular/core';
import { WorkoutSessionsService } from './workout-sessions.service';
import { WorkoutSession } from '../models/workout.model';
import { todayLocalISO, mondayISO } from '../core/utils/date.util';

/** Il minimo che serve per decidere se un giorno e' gia' stato fatto. */
export interface SessionMark {
  dayId: string;
  date: string;
}

/**
 * Quali allenamenti sono gia' stati fatti nella settimana in corso.
 *
 * Vive in un servizio e non dentro la pagina perche' la pagina viene ricreata
 * piu' spesso di quanto sembri (ritorno sulla scheda, rinnovo del token
 * Firebase): una nuova istanza ripartirebbe senza spunte finche' la sua
 * lettura non risponde, e per sempre se quella lettura fallisce.
 *
 * Tiene le sedute GREZZE e ricava la spunta al momento della lettura, invece
 * di salvare un insieme gia' calcolato: cosi' al cambio di settimana le spunte
 * si azzerano da sole anche senza rileggere niente, che e' quello che serve a
 * una PWA lasciata aperta per giorni.
 *
 * La settimana e' quella di CALENDARIO, confrontata lunedi' contro lunedi'.
 * Prima si confrontava il NUMERO di settimana del protocollo, che pero' e'
 * limitato alla durata del programma: finito il protocollo il numero restava
 * fermo all'ultima settimana, e da li' in poi le sedute nuove cadevano sempre
 * in una settimana diversa da quella "corrente" — nessuna spunta compariva
 * piu', mentre quelle dell'ultima settimana del programma restavano accese per
 * sempre. Il lunedi' non ha un tetto: funziona anche fuori dal protocollo.
 */
@Injectable({ providedIn: 'root' })
export class WeeklyProgressService {

  /** Sedute salvate, cosi' come arrivano: e' un signal perche' l'app e'
   *  zoneless ed e' lui a garantire il ridisegno quando i dati arrivano. */
  private saved = signal<SessionMark[]>([]);
  /** Le stesse sedute per intero, com'erano all'ultima lettura: il massimale dei carichi si calcola dalle settimane chiuse. */
  private intere: WorkoutSession[] = [];
  /** Il lunedi' della settimana in cui e' avvenuta l'ultima lettura riuscita. */
  private lettaNelLunedi = '';
  private inFlight: Promise<void> | null = null;
  private letto = false;
  /** Chi vuole sapere quando le sedute sono state rilette (i promemoria). */
  private ascoltatori: (() => void)[] = [];

  /** Le sedute sono arrivate almeno una volta: da qui in poi si leggono senza aspettare. */
  get caricato(): boolean {
    return this.letto;
  }

  constructor(private sessions: WorkoutSessionsService) {}

  /**
   * Rilegge le sedute. Chiamate ravvicinate condividono la stessa lettura
   * invece di moltiplicarla. In caso di errore l'ultimo elenco noto resta:
   * meglio una spunta vecchia di qualche minuto che una lista che si svuota.
   */
  refresh(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.inFlight = this.sessions.listAll()
      .then(rows => {
        // Una seduta senza giorno o senza data non dice niente: si scarta qui,
        // cosi' chi legge piu' avanti non deve difendersi.
        const marks: SessionMark[] = [];
        const intere: WorkoutSession[] = [];
        for (const { session } of rows) {
          if (session?.dayId && session?.date) { marks.push({ dayId: session.dayId, date: session.date }); intere.push(session); }
        }
        this.intere = intere;
        this.saved.set(marks);
        this.letto = true;
        this.lettaNelLunedi = mondayISO(todayLocalISO());
        for (const f of this.ascoltatori) {
          try { f(); } catch (e) { console.error('Dopo la lettura delle sedute:', e); }
        }
      })
      .catch(e => {
        console.error('Lettura delle sedute per le spunte settimanali fallita:', e);
      })
      .finally(() => { this.inFlight = null; });
    return this.inFlight;
  }

  /**
   * L'ultima lettura e' di questa settimana di calendario. Una PWA lasciata aperta
   * oltre il lunedi' ha ancora le sedute lette prima: quelle della settimana appena
   * chiusa possono non esserci tutte, e il massimale si calcola proprio da loro.
   */
  lettaQuestaSettimana(): boolean {
    return this.letto && this.lettaNelLunedi === mondayISO(todayLocalISO());
  }

  /** Da chiamare dopo ogni lettura riuscita delle sedute. */
  dopoOgniLettura(f: () => void): void {
    this.ascoltatori.push(f);
  }

  /** true se il giorno ha almeno una seduta salvata nella settimana corrente. */
  isDone(dayId: string): boolean {
    const week = mondayISO(todayLocalISO());
    return this.saved().some(s => s.dayId === dayId && mondayISO(s.date) === week);
  }

  /** Le sedute salvate, giorno e data: per le settimane di fila (vedi costanza.util). */
  sedute(): readonly SessionMark[] {
    return this.saved();
  }

  /**
   * Le sedute salvate per intero, di tutti i giorni: da qui si calcola il massimale di ogni esercizio
   * (vedi massimale-settimanale.util). Contano solo le settimane chiuse, che una lettura di qualche
   * minuto fa ha gia' per intero: non serve rileggere a ogni apertura della scheda.
   */
  sedutePiene(): readonly WorkoutSession[] {
    return this.intere;
  }

  /** La data dell'ultima seduta salvata, di qualunque giorno; null se non ce n'e' nessuna. */
  ultimaSeduta(): string | null {
    let ultima: string | null = null;
    for (const s of this.saved()) if (ultima === null || s.date > ultima) ultima = s.date;
    return ultima;
  }

  /** Tutti i giorni gia' fatti in questa settimana. */
  doneDayIds(): ReadonlySet<string> {
    const week = mondayISO(todayLocalISO());
    const done = new Set<string>();
    for (const s of this.saved()) {
      if (mondayISO(s.date) === week) done.add(s.dayId);
    }
    return done;
  }
}
