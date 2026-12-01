import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock condivisa: vedi src/test-support/firestore-mock.ts.
vi.mock('firebase/firestore', async () => (await import('../../test-support/firestore-mock')).firestoreMock);

import { contatori, mockDocs } from '../../test-support/firestore-mock';
import type { AppStateService } from './app-state.service';

/**
 * Lo stato dell'app e' un documento solo, letto all'avvio da quattro servizi
 * nello stesso istante (sessione, vista scheda, vista dieta, tema) e poi da
 * ogni pagina. Una lettura per tutti quelli che la chiedono insieme.
 */
describe('AppStateService.load — una lettura per tutti quelli che la chiedono insieme', () => {
  let service: AppStateService;

  beforeEach(async () => {
    mockDocs.clear();
    contatori.getDoc = 0;
    vi.resetModules();
    const { AppStateService } = await import('./app-state.service');
    service = new AppStateService(
      { db: {} } as any,
      { currentUser: () => ({ uid: 'u1' }) } as any,
      { run: (p: Promise<any>) => p } as any,
      { error: vi.fn() } as any
    );
  });

  it('quattro richieste insieme leggono il documento una volta sola', async () => {
    mockDocs.set('app', { themeMode: 'dark', loadPercent: 75 });
    const [a, b, c, d] = await Promise.all([service.load(), service.load(), service.load(), service.load()]);
    expect(contatori.getDoc).toBe(1);
    for (const s of [a, b, c, d]) expect(s).toMatchObject({ themeMode: 'dark', loadPercent: 75 });
  });

  it('a lettura finita lo stato sta in cache: le richieste dopo non leggono piu\'', async () => {
    mockDocs.set('app', { themeMode: 'light' });
    await service.load();
    await service.load();
    await Promise.all([service.load(), service.load()]);
    expect(contatori.getDoc).toBe(1);
  });

  it('senza documento si parte da uno stato vuoto, senza errori', async () => {
    const s = await service.load();
    expect(s.workoutDrafts).toEqual({});
    expect(s.themeMode).toBeNull();
  });

  it('dopo un\'invalidazione la richiesta successiva rilegge e vede il cambiamento', async () => {
    mockDocs.set('app', { themeMode: 'dark' });
    expect((await service.load()).themeMode).toBe('dark');
    mockDocs.set('app', { themeMode: 'light' });
    service.invalidateCache();
    expect((await service.load()).themeMode).toBe('light');
    expect(contatori.getDoc).toBe(2);
  });

  it('una lettura partita prima di una scrittura non rimette in cache dati vecchi', async () => {
    mockDocs.set('app', { themeMode: 'dark' });
    const vecchia = service.load();
    // Una scrittura (qui l'invalidazione che la segue) cambia il documento mentre la lettura vola.
    mockDocs.set('app', { themeMode: 'light' });
    service.invalidateCache();
    await vecchia;
    // La lettura vecchia ha finito dopo: non deve aver riempito la cache con i dati di prima.
    const dopo = await service.load();
    expect(dopo.themeMode).toBe('light');
  });

  it('chi chiede dopo la scrittura non eredita la lettura vecchia ancora in volo', async () => {
    mockDocs.set('app', { themeMode: 'dark' });
    const vecchia = service.load();
    mockDocs.set('app', { themeMode: 'light' });
    service.invalidateCache();
    const nuova = service.load();
    expect(contatori.getDoc).toBe(2);
    await Promise.all([vecchia, nuova]);
    expect((await nuova).themeMode).toBe('light');
  });

  it('se la lettura fallisce, falliscono tutti quelli che aspettavano e la volta dopo si riprova', async () => {
    const firestore: any = await import('firebase/firestore');
    const originale = firestore.getDoc;
    let n = 0;
    const spia = vi.spyOn(firestore, 'getDoc').mockImplementation(async (r: any) => {
      if (n++ === 0) throw new Error('rete');
      return originale(r);
    });
    try {
      const [a, b] = await Promise.allSettled([service.load(), service.load()]);
      expect(a.status).toBe('rejected');
      expect(b.status).toBe('rejected');
      mockDocs.set('app', { themeMode: 'dark' });
      expect((await service.load()).themeMode).toBe('dark');
    } finally {
      spia.mockRestore();
    }
  });
});
