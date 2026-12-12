/**
 * La scala del massimale: i pesi del foglio messi su una riga dall'80 al 100%,
 * cosi' si vede che 107 sta sotto 112 che sta sotto 114,7 senza leggere quattro
 * percentuali una dopo l'altra. Il disegno lo fa il componente; qui le
 * posizioni e da che parte va ogni etichetta.
 *
 * Il massimale cambia a fine settimana (vedi massimale-settimanale.util), quindi
 * un peso sopra il 100% e' un caso normale: ogni volta che si supera la settimana
 * scorsa. Allora la riga prosegue oltre il massimale, segnato da una tacca, invece
 * di ammucchiare tutti i pesi sul bordo.
 */

export interface PuntoScala {
  chiave: string;
  kg: number;
  percento: number;
  /** E' il peso che c'e' nella ruota. */
  scelto: boolean;
}

export interface PuntoDisegnato {
  chiave: string;
  /** Il peso scritto come si scrive qui: "112,2". */
  testo: string;
  /** Posizione sulla riga, 0-100. */
  x: number;
  /** L'etichetta sta sotto la riga invece che sopra. */
  sotto: boolean;
  scelto: boolean;
}

export interface Scala {
  /** Dove comincia la riga, in percentuale del massimale: 80, o meno se un peso sta piu' in basso. */
  inizio: number;
  /** Dove finisce: 100, o piu' in la' (di cinque in cinque, fino al 120) se un peso supera il massimale. */
  fine: number;
  /** Dove sta il massimale (il 100%) sulla riga, 0-100: in fondo se nessun peso lo supera. */
  massimale: number;
  punti: PuntoDisegnato[];
  /** Fra questi due x la riga e' piena: dal peso piu' leggero al piu' pesante. */
  da: number;
  a: number;
}

/** Quanto spazio (su 100) vuole un'etichetta: due vicine si disegnano una sopra e una sotto. */
const SPAZIO_ETICHETTA = 16;
/** Oltre questa percentuale la riga non si allunga: un peso piu' in la' sta sul bordo. */
const FINE_MASSIMA = 120;

const kgIt = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 1 });

/**
 * La scala per questi pesi, o null se non c'e' niente da mettere in scala (meno
 * di due pesi con una percentuale: da solo, un peso non ha un "rispetto a").
 */
export function disegnaScala(punti: readonly PuntoScala[]): Scala | null {
  const validi = punti.filter(p => isFinite(p.percento) && isFinite(p.kg));
  if (validi.length < 2) return null;
  const ordinati = [...validi].sort((a, b) => a.percento - b.percento);

  // Dall'80%, o da un gradino di cinque sotto il peso piu' leggero: la riga non si sprofonda per un peso solo.
  const inizio = Math.max(0, Math.min(80, Math.floor(ordinati[0].percento / 5) * 5));
  // Al centesimo: 55,00000000000001 non e' una posizione, e un test non lo deve sapere.
  // Fino al 100%, o al gradino di cinque sopra il peso piu' pesante se supera il massimale.
  const fine = Math.min(FINE_MASSIMA, Math.max(100, Math.ceil(ordinati[ordinati.length - 1].percento / 5) * 5));
  const x = (percento: number) => Math.round(Math.min(100, Math.max(0, (percento - inizio) / (fine - inizio) * 100)) * 100) / 100;
  const xMassimale = x(100);

  // Il massimale non occupa una riga di etichette: il suo numero sta nella scritta sotto la riga, cosi' tre pesi
  // vicini al 100% si dividono sopra e sotto senza finire uno sull'altro.
  const sopra: number[] = [];
  const sotto: number[] = [];
  const libero = (lato: number[], pos: number) => lato.every(q => Math.abs(q - pos) >= SPAZIO_ETICHETTA);

  const disegnati = ordinati.map(p => {
    const pos = x(p.percento);
    const sulSotto = !libero(sopra, pos) && libero(sotto, pos);
    (sulSotto ? sotto : sopra).push(pos);
    return { chiave: p.chiave, testo: kgIt(p.kg), x: pos, sotto: sulSotto, scelto: p.scelto };
  });

  return { inizio, fine, massimale: xMassimale, punti: disegnati, da: disegnati[0].x, a: disegnati[disegnati.length - 1].x };
}
