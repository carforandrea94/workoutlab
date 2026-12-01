import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  STATISTICHE_KEY, salvaConsensoStatistiche, statisticheConsentite, togliCookieStatistiche
} from './statistiche.util';

describe('statistiche d\'uso — il consenso', () => {
  beforeEach(() => localStorage.removeItem(STATISTICHE_KEY));
  afterEach(() => localStorage.removeItem(STATISTICHE_KEY));

  it('senza una scelta sono spente', () => {
    expect(statisticheConsentite()).toBe(false);
  });

  it('accese si ricordano, spente si dimenticano', () => {
    salvaConsensoStatistiche(true);
    expect(statisticheConsentite()).toBe(true);
    salvaConsensoStatistiche(false);
    expect(statisticheConsentite()).toBe(false);
    expect(localStorage.getItem(STATISTICHE_KEY)).toBeNull();
  });

  it('solo un "1" vale come consenso: un valore qualsiasi non accende niente', () => {
    for (const v of ['true', 'yes', '0', '', 'on']) {
      localStorage.setItem(STATISTICHE_KEY, v);
      expect(statisticheConsentite(), v).toBe(false);
    }
  });

  it('se l\'archivio non risponde restano spente, senza errori', () => {
    const originale = Storage.prototype.getItem;
    Storage.prototype.getItem = () => { throw new Error('bloccato'); };
    try {
      expect(statisticheConsentite()).toBe(false);
    } finally {
      Storage.prototype.getItem = originale;
    }
  });
});

describe('statistiche d\'uso — i cookie di Analytics si tolgono', () => {
  /** Un documento finto che registra le scritture di cookie. */
  function finto(cookie: string) {
    const scritte: string[] = [];
    return {
      scritte,
      doc: {
        get cookie() { return cookie; },
        set cookie(v: string) { scritte.push(v); }
      }
    };
  }

  it('cancella _ga, _ga_<id>, _gid e _gat, e non tocca gli altri', () => {
    const { doc, scritte } = finto('sessione=abc; _ga=GA1.1.1; _ga_ABC123=GS1; _gid=x; _gat=1; altro=2');
    togliCookieStatistiche(doc, 'workout-lab-8c567.web.app');
    const nomi = new Set(scritte.map(s => s.split('=')[0]));
    expect([...nomi].sort()).toEqual(['_ga', '_ga_ABC123', '_gat', '_gid']);
    expect(scritte.every(s => s.includes('expires=Thu, 01 Jan 1970'))).toBe(true);
  });

  it('prova senza dominio e con ogni suffisso del sito, perche\' non sa con quale e\' stato scritto', () => {
    const { doc, scritte } = finto('_ga=GA1.1.1');
    togliCookieStatistiche(doc, 'workout-lab-8c567.web.app');
    expect(scritte).toContain('_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/');
    expect(scritte).toContain('_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=workout-lab-8c567.web.app');
    expect(scritte).toContain('_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=web.app');
    // Un dominio senza punto ("app") il browser lo rifiuta: non si prova.
    expect(scritte.some(s => s.endsWith('domain=app'))).toBe(false);
  });

  it('su localhost basta il cookie senza dominio', () => {
    const { doc, scritte } = finto('_ga=1');
    togliCookieStatistiche(doc, 'localhost');
    expect(scritte).toEqual([
      '_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/',
      '_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=localhost'
    ]);
  });

  it('senza cookie di Analytics non scrive niente', () => {
    const { doc, scritte } = finto('sessione=abc; gatto=1; _gaming=2');
    togliCookieStatistiche(doc, 'workout-lab-8c567.web.app');
    expect(scritte).toEqual([]);
  });
});
