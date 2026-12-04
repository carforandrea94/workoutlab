import { describe, expect, it } from 'vitest';
import { CENTIMETRI_FIELDS, PLICHE_FIELDS } from '../../models/measurement.model';
import {
  CORPO_ALTEZZA, CORPO_LARGHEZZA, LIMITE_MISURA, MEZZA_PIEGA, PUNTI_CORPO, ancoraEtichetta, fettucciaDa, immagineCorpo,
  latiDellaPersona, latiDelSito, latoDelGruppo, latoPerVedere, piegaDa, puntiVisibili, validaMisura
} from './corpo-misure.util';

const CHIAVI_CM = CENTIMETRI_FIELDS.map(f => f.key);
const CHIAVI_PLICHE = PLICHE_FIELDS.map(f => f.key);
const SESSI = ['m', 'f'] as const;

describe('corpo-misure.util: dove sta ogni misura', () => {
  it('ogni misura di centimetri e pliche ha un punto, per l\'uomo e per la donna', () => {
    for (const sesso of SESSI) {
      for (const chiave of [...CHIAVI_CM, ...CHIAVI_PLICHE]) {
        expect(latiDelSito(sesso, chiave).length, `${sesso} ${chiave}`).toBeGreaterThan(0);
      }
    }
  });

  it('uomo e donna hanno le stesse misure sugli stessi lati: cambiano solo le posizioni', () => {
    for (const lato of ['f', 'b'] as const) {
      expect(Object.keys(PUNTI_CORPO.f[lato]).sort()).toEqual(Object.keys(PUNTI_CORPO.m[lato]).sort());
    }
  });

  it('i lati: torace, vita, fianchi e spalle da tutti e due; bicipiti e quadricipiti davanti; tricipite, sottoscapolare e lombare dietro', () => {
    for (const sesso of SESSI) {
      for (const k of ['cmTorace', 'cmVita', 'cmFianchi', 'cmSpalle'] as const) expect(latiDelSito(sesso, k)).toEqual(['f', 'b']);
      for (const k of ['cmBicipiteDx', 'cmBicipiteSx', 'cmQuadricipiteDx', 'cmQuadricipiteSx', 'plicaPettorale', 'plicaAddominale', 'plicaIliaca', 'plicaQuadricipite'] as const) {
        expect(latiDelSito(sesso, k), k).toEqual(['f']);
      }
      for (const k of ['plicaTricipite', 'plicaSottoscapolare', 'plicaLombare'] as const) expect(latiDelSito(sesso, k), k).toEqual(['b']);
    }
  });

  it('le posizioni stanno dentro l\'immagine (0-100%), fettucce comprese', () => {
    for (const sesso of SESSI) {
      for (const lato of ['f', 'b'] as const) {
        for (const [chiave, punto] of Object.entries(PUNTI_CORPO[sesso][lato])) {
          const numeri = [...punto!.p, ...(punto!.t ?? [])];
          for (const n of numeri) {
            expect(n, `${sesso} ${lato} ${chiave}`).toBeGreaterThanOrEqual(0);
            expect(n, `${sesso} ${lato} ${chiave}`).toBeLessThanOrEqual(100);
          }
        }
      }
    }
  });

  it('un punto non sta sullo stesso pixel di un altro dello stesso gruppo e lato (si toccherebbe l\'uno per l\'altro)', () => {
    for (const sesso of SESSI) {
      for (const lato of ['f', 'b'] as const) {
        for (const ordine of [CHIAVI_CM, CHIAVI_PLICHE]) {
          const v = puntiVisibili(sesso, lato, ordine);
          for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
            const dx = (v[i].punto.p[0] - v[j].punto.p[0]) * CORPO_LARGHEZZA / 100;
            const dy = (v[i].punto.p[1] - v[j].punto.p[1]) * CORPO_ALTEZZA / 100;
            expect(Math.hypot(dx, dy), `${sesso} ${lato} ${v[i].chiave} / ${v[j].chiave}`).toBeGreaterThan(20);
          }
        }
      }
    }
  });
});

describe('corpo-misure.util: puntiVisibili e il lato giusto', () => {
  it('rispetta l\'ordine del gruppo e salta le misure che da quel lato non si vedono', () => {
    expect(puntiVisibili('m', 'b', CHIAVI_CM).map(p => p.chiave)).toEqual(['cmVita', 'cmFianchi', 'cmTorace', 'cmSpalle']);
    expect(puntiVisibili('m', 'f', CHIAVI_PLICHE).map(p => p.chiave)).toEqual(['plicaAddominale', 'plicaIliaca', 'plicaPettorale', 'plicaQuadricipite']);
    expect(puntiVisibili('f', 'b', CHIAVI_PLICHE).map(p => p.chiave)).toEqual(['plicaTricipite', 'plicaSottoscapolare', 'plicaLombare']);
  });

  it('latoPerVedere: resta dov\'e\' se la misura ci sta, altrimenti gira', () => {
    expect(latoPerVedere('m', 'cmVita', 'b')).toBe('b');
    expect(latoPerVedere('m', 'cmBicipiteDx', 'b')).toBe('f');
    expect(latoPerVedere('m', 'plicaTricipite', 'f')).toBe('b');
    expect(latoPerVedere('f', 'plicaPettorale', 'f')).toBe('f');
  });

  it('una misura senza punto (il peso) lascia il lato com\'e\'', () => {
    expect(latoPerVedere('m', 'peso', 'b')).toBe('b');
    expect(latoPerVedere('m', 'peso', 'f')).toBe('f');
  });

  it('latoDelGruppo: se da questo lato non c\'e\' niente, l\'altro', () => {
    expect(latoDelGruppo('m', CHIAVI_CM, 'f')).toBe('f');
    expect(latoDelGruppo('m', CHIAVI_PLICHE, 'b')).toBe('b');
    expect(latoDelGruppo('m', ['plicaTricipite'], 'f')).toBe('b');
    expect(latoDelGruppo('m', ['cmBicipiteDx'], 'b')).toBe('f');
  });

  it('Dx e Sx sono della persona: di fronte la destra e\' a sinistra dello schermo, di schiena il contrario', () => {
    expect(latiDellaPersona('f')).toEqual({ sinistraSchermo: 'Dx', destraSchermo: 'Sx' });
    expect(latiDellaPersona('b')).toEqual({ sinistraSchermo: 'Sx', destraSchermo: 'Dx' });
  });

  it('Bicipite Dx sta a sinistra dello schermo, Sx a destra (davanti)', () => {
    for (const sesso of SESSI) {
      const f = PUNTI_CORPO[sesso].f;
      expect(f.cmBicipiteDx!.p[0]).toBeLessThan(50);
      expect(f.cmBicipiteSx!.p[0]).toBeGreaterThan(50);
      expect(f.cmQuadricipiteDx!.p[0]).toBeLessThan(50);
      expect(f.cmQuadricipiteSx!.p[0]).toBeGreaterThan(50);
    }
  });
});

describe('corpo-misure.util: segni disegnati', () => {
  it('la fettuccia porta gli estremi in percentuale sulle unita\' dell\'SVG', () => {
    const g = fettucciaDa({ p: [10, 20], t: [10, 20, 90, 20] })!;
    expect(g.x1).toBeCloseTo(CORPO_LARGHEZZA * 0.1);
    expect(g.x2).toBeCloseTo(CORPO_LARGHEZZA * 0.9);
    expect(g.y1).toBeCloseTo(CORPO_ALTEZZA * 0.2);
    expect(g.y2).toBeCloseTo(CORPO_ALTEZZA * 0.2);
    expect(fettucciaDa({ p: [10, 20] })).toBeNull();
  });

  it('la piega: verticale a 0 gradi, lunga due volte la mezza piega, centrata sul pallino', () => {
    const g = piegaDa({ p: [50, 50], a: 0 })!;
    const cx = CORPO_LARGHEZZA / 2, cy = CORPO_ALTEZZA / 2;
    expect(g.x1).toBeCloseTo(cx);
    expect(g.x2).toBeCloseTo(cx);
    expect(g.y1 - g.y2).toBeCloseTo(2 * MEZZA_PIEGA);
    expect((g.y1 + g.y2) / 2).toBeCloseTo(cy);
  });

  it('la piega inclinata di 45 gradi ha la cima a destra; con un angolo negativo, a sinistra', () => {
    const destra = piegaDa({ p: [50, 50], a: 45 })!;
    expect(destra.x2).toBeGreaterThan(destra.x1);
    const sinistra = piegaDa({ p: [50, 50], a: -45 })!;
    expect(sinistra.x2).toBeLessThan(sinistra.x1);
    expect(Math.hypot(destra.x2 - destra.x1, destra.y2 - destra.y1)).toBeCloseTo(2 * MEZZA_PIEGA);
  });

  it('senza angolo (la plica lombare) o senza punto, niente piega', () => {
    expect(piegaDa({ p: [50, 50], a: null })).toBeNull();
    expect(piegaDa({ p: [50, 50] })).toBeNull();
  });

  it('l\'etichetta si apre verso il centro, per non uscire dallo schermo', () => {
    expect(ancoraEtichetta(20)).toBe('sinistra');
    expect(ancoraEtichetta(80)).toBe('destra');
    expect(ancoraEtichetta(50)).toBe('centro');
    expect(ancoraEtichetta(38)).toBe('centro');
    expect(ancoraEtichetta(62)).toBe('centro');
    expect(ancoraEtichetta(62.5)).toBe('destra');
    expect(ancoraEtichetta(71)).toBe('destra');
    expect(ancoraEtichetta(37.5)).toBe('sinistra');
    expect(ancoraEtichetta(29)).toBe('sinistra');
  });

  it('il nome del file: sesso, lato e tema', () => {
    expect(immagineCorpo('m', 'f', false)).toBe('corpo/uomo-fronte-scuro.webp');
    expect(immagineCorpo('f', 'b', true)).toBe('corpo/donna-retro-chiaro.webp');
    expect(immagineCorpo('m', 'b', true)).toBe('corpo/uomo-retro-chiaro.webp');
    expect(immagineCorpo('f', 'f', false)).toBe('corpo/donna-fronte-scuro.webp');
  });
});

describe('corpo-misure.util: validaMisura', () => {
  it('accetta la virgola e il punto, e salva con la virgola', () => {
    expect(validaMisura('82,5', 'cm')).toEqual({ ok: true, testo: '82,5', valore: 82.5 });
    expect(validaMisura('82.5', 'cm')).toEqual({ ok: true, testo: '82,5', valore: 82.5 });
    expect(validaMisura(' 12 ', 'mm')).toEqual({ ok: true, testo: '12', valore: 12 });
  });

  it('arrotonda ai centesimi', () => {
    expect(validaMisura('12,345', 'mm')).toEqual({ ok: true, testo: '12,35', valore: 12.35 });
  });

  it('il vuoto e il testo non sono numeri', () => {
    for (const t of ['', '  ', 'abc', '12 cm', '1,2,3', '-5', '+5', '5,', ',5']) {
      const e = validaMisura(t, 'cm');
      expect(e.ok, t).toBe(false);
      if (!e.ok) expect(e.errore).toBe('Scrivi un numero, per esempio 82,5.');
    }
  });

  it('sotto 1 o sopra il limite dell\'unita\' non va: 250 cm, 80 mm', () => {
    expect(LIMITE_MISURA).toEqual({ cm: 250, mm: 80 });
    expect(validaMisura('250', 'cm').ok).toBe(true);
    expect(validaMisura('250,5', 'cm')).toEqual({ ok: false, errore: 'Scrivi un numero fra 1 e 250, per esempio 82,5.' });
    expect(validaMisura('80', 'mm').ok).toBe(true);
    expect(validaMisura('81', 'mm')).toEqual({ ok: false, errore: 'Scrivi un numero fra 1 e 80, per esempio 12,5.' });
    expect(validaMisura('0', 'mm').ok).toBe(false);
    expect(validaMisura('0,5', 'cm').ok).toBe(false);
    expect(validaMisura('1', 'cm').ok).toBe(true);
  });
});
