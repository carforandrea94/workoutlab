import { ChangeDetectionStrategy, Component, computed, input, output, signal, viewChild } from '@angular/core';
import { IonButton, IonInput, IonModal } from '@ionic/angular';
import { MeasureField } from '../../models/measurement.model';
import { quandoBreve } from '../../core/utils/date.util';
import { numeroIt, uguale, variazioneIt } from '../../core/utils/grafico-andamento.util';
import { validaMisura } from '../../core/utils/corpo-misure.util';

/** Quante misure disegna la linea sotto il titolo: le ultime, abbastanza per vedere dove va. */
export const PUNTI_LINEA = 12;
const LARGHEZZA = 120;
const ALTEZZA = 32;
const MARGINE = 4;

/**
 * Il foglio dal basso che si apre toccando un punto del corpo: la misura, l'ultima
 * volta che e' stata presa, come e' andata dalla volta prima, e il campo dove scrivere
 * quella di oggi. Salvare non chiude da solo: lo fa chi apre il foglio, a salvataggio
 * riuscito, cosi' un errore lascia il numero scritto dov'e'.
 */
@Component({
  selector: 'app-foglio-misura',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonModal, IonInput, IonButton],
  templateUrl: './foglio-misura.component.html'
})
export class FoglioMisuraComponent {
  readonly campo = input<MeasureField | null>(null);
  /** L'ultimo valore registrato e il giorno, se c'e'. */
  readonly ultimo = input<{ value: string; date: string } | null>(null);
  /** Tutti i valori della misura, dal piu' vecchio al piu' recente. */
  readonly serie = input<readonly number[]>([]);
  readonly aperto = input(false);
  /** Mentre il salvataggio e' in corso il tasto e' spento. */
  readonly salvando = input(false);
  /** Il numero da salvare, gia' controllato e scritto con la virgola. */
  readonly salva = output<string>();
  readonly chiudi = output<void>();

  readonly testo = signal('');
  /** L'errore si mostra dopo il primo tentativo di salvare: non mentre si scrive la prima cifra. */
  readonly provato = signal(false);

  private readonly campoTesto = viewChild<IonInput>('campoTesto');

  readonly esito = computed(() => validaMisura(this.testo(), this.campo()?.unit ?? ''));
  readonly errore = computed(() => {
    const e = this.esito();
    return this.provato() && !e.ok ? e.errore : '';
  });

  readonly ultimaVolta = computed(() => {
    const campo = this.campo(), u = this.ultimo();
    if (!campo || !u) return 'Ancora nessuna misura';
    return `Ultima volta ${u.value} ${campo.unit} · ${quandoBreve(u.date)}`;
  });

  /** Come e' andata dalla volta prima: serve almeno una misura precedente. */
  readonly variazione = computed(() => {
    const serie = this.serie(), unita = this.campo()?.unit ?? '';
    if (serie.length < 2) return null;
    const d = serie[serie.length - 1] - serie[serie.length - 2];
    return uguale(d) ? 'Uguale alla volta prima' : `${variazioneIt(d)} ${unita} dalla volta prima`;
  });

  /** La linea sotto il titolo: le ultime misure, la piu' recente con un punto pieno. */
  readonly linea = computed(() => {
    const valori = this.serie().slice(-PUNTI_LINEA);
    if (valori.length < 2) return null;
    const min = Math.min(...valori), max = Math.max(...valori);
    const passo = (LARGHEZZA - 2 * MARGINE) / (valori.length - 1);
    const punti = valori.map((v, i) => ({
      x: MARGINE + i * passo,
      y: max === min ? ALTEZZA / 2 : MARGINE + (max - v) / (max - min) * (ALTEZZA - 2 * MARGINE)
    }));
    const ultimo = punti[punti.length - 1];
    return {
      larghezza: LARGHEZZA,
      altezza: ALTEZZA,
      percorso: punti.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '),
      cx: ultimo.x,
      cy: ultimo.y,
      descrizione: `Ultime ${valori.length} misure, da ${numeroIt(valori[0])} a ${numeroIt(valori[valori.length - 1])} ${this.campo()?.unit ?? ''}`
    };
  });

  /** Ogni volta che si apre il foglio parte pulito. */
  preparaFoglio(): void {
    this.testo.set('');
    this.provato.set(false);
  }

  scrivi(ev: Event): void {
    this.testo.set(((ev as CustomEvent<{ value?: string | null }>).detail?.value ?? '').toString());
  }

  conferma(): void {
    if (this.salvando()) return;
    this.provato.set(true);
    const e = this.esito();
    if (e.ok) this.salva.emit(e.testo);
  }

  /** Aperto il foglio, il cursore e' gia' nel campo: si scrive subito. */
  messoAFuoco(): void {
    void this.campoTesto()?.setFocus();
  }
}
