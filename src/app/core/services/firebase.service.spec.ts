import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  isSupported: vi.fn(),
  getAnalytics: vi.fn(),
  setAnalyticsCollectionEnabled: vi.fn(),
  deleteInstallations: vi.fn(),
  getInstallations: vi.fn()
}));

vi.mock('firebase/app', () => ({ initializeApp: () => ({ nome: 'app' }) }));
vi.mock('firebase/firestore', () => ({ initializeFirestore: () => ({}), connectFirestoreEmulator: () => {} }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({}), connectAuthEmulator: () => {} }));
vi.mock('firebase/analytics', () => ({
  isSupported: m.isSupported,
  getAnalytics: m.getAnalytics,
  setAnalyticsCollectionEnabled: m.setAnalyticsCollectionEnabled
}));
vi.mock('firebase/installations', () => ({
  getInstallations: m.getInstallations,
  deleteInstallations: m.deleteInstallations
}));

import type { FirebaseService } from './firebase.service';
import { STATISTICHE_KEY } from '../utils/statistiche.util';

/**
 * I moduli sono condivisi fra i file di test (isolate: false): se un altro file
 * ha gia' caricato il servizio, ha legato le funzioni VERE di firebase/* e le
 * mock di qui non lo raggiungerebbero - fallimento che dipende dall'ordine dei
 * file. Ricaricarlo dopo la registrazione delle mock lo lega alle mock.
 */
async function nuovo(): Promise<FirebaseService> {
  vi.resetModules();
  const { FirebaseService } = await import('./firebase.service');
  return new FirebaseService();
}

/**
 * Le statistiche d'uso (Google Analytics) sono un trattamento che chiede il
 * consenso: finche' nessuno le accende non deve partire niente di Google -
 * ne' lo script, ne' l'identificativo, ne' i cookie.
 */
describe('FirebaseService — le statistiche d\'uso partono solo col consenso', () => {
  beforeEach(() => {
    localStorage.removeItem(STATISTICHE_KEY);
    for (const f of Object.values(m)) f.mockReset();
    m.isSupported.mockResolvedValue(true);
    m.getAnalytics.mockReturnValue({ nome: 'analytics' });
    m.deleteInstallations.mockResolvedValue(undefined);
    m.getInstallations.mockReturnValue({ nome: 'installazioni' });
  });
  afterEach(() => localStorage.removeItem(STATISTICHE_KEY));

  const pronto = () => new Promise<void>(r => setTimeout(r, 0));

  it('all\'avvio, senza consenso, Analytics non viene nemmeno interrogato', async () => {
    const fb = await nuovo();
    await pronto();
    expect(fb.statistiche()).toBe(false);
    expect(m.isSupported).not.toHaveBeenCalled();
    expect(m.getAnalytics).not.toHaveBeenCalled();
    expect(fb.analytics).toBeNull();
  });

  it('all\'avvio, con il consenso dato in passato, parte e raccoglie', async () => {
    localStorage.setItem(STATISTICHE_KEY, '1');
    const fb = await nuovo();
    await pronto();
    expect(fb.statistiche()).toBe(true);
    expect(m.getAnalytics).toHaveBeenCalledTimes(1);
    expect(m.setAnalyticsCollectionEnabled).toHaveBeenCalledWith({ nome: 'analytics' }, true);
    expect(fb.analytics).toEqual({ nome: 'analytics' });
  });

  it('accenderle dalle Impostazioni le avvia e ricorda la scelta', async () => {
    const fb = await nuovo();
    await fb.impostaStatistiche(true);
    expect(fb.statistiche()).toBe(true);
    expect(localStorage.getItem(STATISTICHE_KEY)).toBe('1');
    expect(m.getAnalytics).toHaveBeenCalledTimes(1);
    expect(m.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ nome: 'analytics' }, true);
  });

  it('spegnerle ferma la raccolta, toglie l\'identificativo e dimentica la scelta', async () => {
    const fb = await nuovo();
    await fb.impostaStatistiche(true);
    await fb.impostaStatistiche(false);
    expect(fb.statistiche()).toBe(false);
    expect(localStorage.getItem(STATISTICHE_KEY)).toBeNull();
    expect(m.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ nome: 'analytics' }, false);
    expect(m.deleteInstallations).toHaveBeenCalledWith({ nome: 'installazioni' });
  });

  it('spegnerle toglie anche i cookie di Analytics di questo dispositivo, e lascia gli altri', async () => {
    document.cookie = '_ga=GA1.1.123; path=/';
    document.cookie = '_ga_ABC123=GS1.1.456; path=/';
    document.cookie = 'altro=resta; path=/';
    const fb = await nuovo();
    await fb.impostaStatistiche(true);
    await fb.impostaStatistiche(false);
    expect(document.cookie).not.toContain('_ga');
    expect(document.cookie).toContain('altro=resta');
    document.cookie = 'altro=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('riaccese nella stessa apertura, raccolgono di nuovo', async () => {
    const fb = await nuovo();
    await fb.impostaStatistiche(true);
    await fb.impostaStatistiche(false);
    await fb.impostaStatistiche(true);
    expect(m.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith({ nome: 'analytics' }, true);
  });

  it('spegnerle quando non sono mai partite non da errori e non chiama Analytics', async () => {
    const fb = await nuovo();
    await expect(fb.impostaStatistiche(false)).resolves.toBeUndefined();
    expect(m.setAnalyticsCollectionEnabled).not.toHaveBeenCalled();
  });

  it('se si cambia idea mentre il browser risponde, non parte', async () => {
    let risolvi!: (v: boolean) => void;
    m.isSupported.mockReturnValue(new Promise<boolean>(r => { risolvi = r; }));
    const fb = await nuovo();
    const accese = fb.impostaStatistiche(true);
    await fb.impostaStatistiche(false);
    risolvi(true);
    await accese;
    expect(m.getAnalytics).not.toHaveBeenCalled();
  });

  it('dove il browser non le supporta resta tutto fermo, senza errori', async () => {
    m.isSupported.mockResolvedValue(false);
    const fb = await nuovo();
    await expect(fb.impostaStatistiche(true)).resolves.toBeUndefined();
    expect(m.getAnalytics).not.toHaveBeenCalled();
  });

  it('un errore di Analytics non rompe l\'app', async () => {
    m.getAnalytics.mockImplementation(() => { throw new Error('bloccato'); });
    const fb = await nuovo();
    await expect(fb.impostaStatistiche(true)).resolves.toBeUndefined();
    expect(fb.analytics).toBeNull();
  });
});
