/**
 * Una lettura di un'intera raccolta Firestore, condivisa fra chi la chiede
 * nello stesso momento.
 *
 * Le pagine e le tessere si disegnano a decine di millisecondi l'una
 * dall'altra e ognuna chiedeva "tutte le sedute" o "tutte le misure" per
 * conto suo: entrando in Progressi la stessa raccolta veniva letta due volte,
 * e Firestore conta ogni documento letto. Qui chi arriva mentre una lettura e'
 * ancora in corso aspetta quella invece di avviarne un'altra.
 *
 * Non e' una cache: a lettura finita la volta dopo si rilegge, e quindi si
 * vede quello che e' cambiato. E una scrittura rende vecchia la lettura che
 * stava volando: chi chiede dopo ne ottiene una nuova (vedi scrivendo).
 *
 * A ogni chiamante tocca una copia dell'elenco, cosi' chi lo ordina o lo
 * rovescia sul posto non cambia quello che legge un altro.
 */
export class LetturaCondivisa<E> {
  private inVolo: Promise<E[]> | null = null;

  constructor(private readonly leggi: () => Promise<E[]>) {}

  esegui(): Promise<E[]> {
    if (!this.inVolo) {
      const p: Promise<E[]> = this.leggi().finally(() => {
        if (this.inVolo === p) this.inVolo = null;
      });
      this.inVolo = p;
    }
    return this.inVolo.then(righe => [...righe]);
  }

  /** La lettura in corso non vale piu': chi chiede da ora ne avvia una nuova. */
  invalida(): void {
    this.inVolo = null;
  }

  /**
   * Esegue una scrittura e rende vecchia la lettura in corso, prima e dopo:
   * prima perche' chi chiede mentre si scrive non ne erediti una cominciata
   * con i dati di prima, dopo perche' una lettura partita a meta' scrittura
   * potrebbe non averla vista.
   */
  async scrivendo<R>(scrittura: () => Promise<R>): Promise<R> {
    this.invalida();
    try {
      return await scrittura();
    } finally {
      this.invalida();
    }
  }
}
