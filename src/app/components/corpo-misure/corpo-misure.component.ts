import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, input, output, signal, untracked, viewChild } from '@angular/core';
import { CATEGORY_FIELDS, MeasurementKey, MeasureField } from '../../models/measurement.model';
import { Sex } from '../../core/models/user.model';
import {
  CORPO_ALTEZZA, CORPO_ASPETTO, CORPO_LARGHEZZA, GruppoCorpo, LatoCorpo,
  ancoraEtichetta, fettucciaDa, immagineCorpo, latiDellaPersona, latoDelGruppo, latoPerVedere, piegaDa, puntiVisibili
} from '../../core/utils/corpo-misure.util';

/** Un pallino sul corpo, pronto da disegnare. */
interface Pallino {
  chiave: MeasurementKey;
  x: number;
  y: number;
  ancora: 'sinistra' | 'destra' | 'centro';
  pieno: boolean;
  scelto: boolean;
  etichetta: string;
  aria: string;
}

/** La fettuccia di una circonferenza, o la piega di una plica: gli estremi nelle unita' dell'SVG. */
interface Segno {
  chiave: MeasurementKey;
  tipo: 'fettuccia' | 'piega';
  scelto: boolean;
  x1: number; y1: number; x2: number; y2: number;
}

/** Di quanto si ingrandisce il corpo: il busto, dove i punti sono piu' fitti. */
export const INGRANDIMENTO = 1.7;
/** L'altezza del corpo intero, in pixel. */
export const ALTEZZA_CORPO = 500;

/**
 * Il corpo della persona, di fronte e di schiena, con un pallino per ogni misura
 * del gruppo (circonferenze o pliche). Toccare un pallino apre quella misura:
 * e' un altro modo di scegliere cosa registrare, e le misure sono le stesse della
 * lista, quindi la lista resta per chi non vede o ha le dita grosse.
 *
 * Sulle circonferenze la fettuccia mostra dove passa il metro; sulle pliche il
 * segno spesso e' la piega da pizzicare. Il pallino e' pieno se la misura ha
 * un valore. Le misure che si vedono solo dietro (tricipite, sottoscapolare,
 * lombare) o solo davanti (bicipiti, quadricipiti) girano il corpo da sole
 * quando una di loro viene scelta altrove.
 *
 * Le immagini (uomo e donna, fronte e retro, chiare e scure) sono in
 * public/corpo, una alla volta: vedi LEGGIMI.txt per la licenza.
 */
@Component({
  selector: 'app-corpo-misure',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './corpo-misure.component.html'
})
export class CorpoMisureComponent {
  readonly sesso = input.required<Sex>();
  readonly gruppo = input.required<GruppoCorpo>();
  /** Tema chiaro: l'immagine e' disegnata per lo sfondo, chiara o scura. */
  readonly chiaro = input(false);
  /** L'ultimo valore di ogni misura, come l'ha scritto chi l'ha presa (con la virgola). */
  readonly ultimi = input<Partial<Record<MeasurementKey, string>>>({});
  /** La misura scelta, se ce n'e' una: il pallino si ingrandisce e il corpo si gira dal suo lato. */
  readonly scelta = input<MeasurementKey | null>(null);
  /** Toccato un pallino. */
  readonly apri = output<MeasurementKey>();

  readonly lato = signal<LatoCorpo>('f');
  readonly ingrandito = signal(false);
  readonly zoom = INGRANDIMENTO;
  readonly altezza = ALTEZZA_CORPO;
  readonly viewBox = `0 0 ${CORPO_LARGHEZZA} ${CORPO_ALTEZZA}`;

  private readonly palco = viewChild<ElementRef<HTMLElement>>('palco');

  private readonly campi = computed<readonly MeasureField[]>(() => CATEGORY_FIELDS[this.gruppo()]);
  private readonly ordine = computed(() => this.campi().map(f => f.key));
  private readonly nomi = computed(() => new Map(this.campi().map(f => [f.key, f.label] as const)));
  private readonly unita = computed(() => this.campi()[0]?.unit ?? '');

  private readonly visibili = computed(() => puntiVisibili(this.sesso(), this.lato(), this.ordine()));

  readonly immagine = computed(() => immagineCorpo(this.sesso(), this.lato(), this.chiaro()));
  readonly descrizione = computed(() =>
    `${this.sesso() === 'm' ? 'Atleta uomo' : 'Atleta donna'}, visto ${this.lato() === 'f' ? 'di fronte' : 'di schiena'}`);
  readonly etichetteLati = computed(() => latiDellaPersona(this.lato()));

  readonly pallini = computed<Pallino[]>(() => {
    const nomi = this.nomi(), unita = this.unita(), ultimi = this.ultimi(), scelta = this.scelta();
    return this.visibili().map(({ chiave, punto }) => {
      const nome = nomi.get(chiave) ?? chiave;
      const valore = ultimi[chiave] ?? null;
      return {
        chiave,
        x: punto.p[0],
        y: punto.p[1],
        ancora: ancoraEtichetta(punto.p[0]),
        pieno: valore !== null,
        scelto: scelta === chiave,
        etichetta: valore !== null ? `${nome} · ${valore} ${unita}` : `${nome} · —`,
        aria: valore !== null ? `${nome}, ${valore} ${unita}. Apri` : `${nome}, nessun dato. Apri`
      };
    });
  });

  readonly segni = computed<Segno[]>(() => {
    const scelta = this.scelta();
    const fuori: Segno[] = [];
    for (const { chiave, punto } of this.visibili()) {
      const g = punto.t ? fettucciaDa(punto) : piegaDa(punto);
      if (!g) continue;
      fuori.push({ chiave, tipo: punto.t ? 'fettuccia' : 'piega', scelto: scelta === chiave, ...g });
    }
    return fuori;
  });

  constructor() {
    // Cambiato gruppo o sesso, o scelta una misura: il corpo si gira dal lato dove si vede.
    effect(() => {
      const sesso = this.sesso(), gruppo = this.gruppo(), scelta = this.scelta();
      const ordine = untracked(this.ordine);
      const attuale = untracked(this.lato);
      const giusto = scelta && ordine.includes(scelta)
        ? latoPerVedere(sesso, scelta, attuale)
        : latoDelGruppo(sesso, ordine, attuale);
      void gruppo;
      if (giusto !== attuale) this.lato.set(giusto);
    });
    // Ingrandito, il punto scelto (o il torace) si porta al centro del riquadro.
    effect(() => {
      const ingrandito = this.ingrandito(), scelta = this.scelta(), lato = this.lato(), sesso = this.sesso();
      const palco = this.palco()?.nativeElement;
      if (!palco) return;
      if (!ingrandito) { this.scorri(palco, { left: 0, top: 0, behavior: 'auto' }); return; }
      const punto = puntiVisibili(sesso, lato, untracked(this.ordine)).find(p => p.chiave === scelta)?.punto.p ?? [50, 34];
      const h = ALTEZZA_CORPO * INGRANDIMENTO, w = h * CORPO_ASPETTO;
      // Il riquadro cambia misura di colpo (niente transizione sull'altezza): si centra subito, senza scorrere piano.
      setTimeout(() => this.scorri(palco, {
        left: punto[0] / 100 * w - palco.clientWidth / 2,
        top: punto[1] / 100 * h - palco.clientHeight / 2,
        behavior: 'auto'
      }), 30);
    });
  }

  vaiA(lato: LatoCorpo): void {
    this.lato.set(lato);
    const palco = this.palco()?.nativeElement;
    if (palco) this.scorri(palco, { top: 0, behavior: 'auto' });
  }

  /** Dove manca scrollTo (gli ambienti di prova senza layout) il palco resta com'e'. */
  private scorri(palco: HTMLElement, a: ScrollToOptions): void {
    if (typeof palco.scrollTo === 'function') palco.scrollTo(a);
  }

  alterna(): void {
    this.ingrandito.update(v => !v);
  }
}
