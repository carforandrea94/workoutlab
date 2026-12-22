import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock condivisa: vedi src/test-support/firestore-mock.ts.
vi.mock('firebase/firestore', async () => (await import('../../test-support/firestore-mock')).firestoreMock);

import { DELETE_FIELD, mockDocs } from '../../test-support/firestore-mock';
import type { AppStateService } from './app-state.service';

/**
 * Lo stato dell'app e' un documento solo, e si scrive un campo per volta. Qui:
 * cambiarne tanti nello stesso colpo, togliendo quelli messi a null.
 */
describe('AppStateService.patchFields', () => {
  let service: AppStateService;
  let toast: { error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockDocs.clear();
    // Vedi workout-sessions.service.spec: il servizio va ricaricato dopo la mock.
    vi.resetModules();
    const { AppStateService } = await import('./app-state.service');
    toast = { error: vi.fn() };
    service = new AppStateService(
      { db: {} } as any,
      { currentUser: () => ({ uid: 'u1' }) } as any,
      { run: (p: Promise<any>) => p } as any,
      toast as any
    );
  });

  it('scrive tutti i campi insieme, ciascuno al suo percorso', async () => {
    await service.patchFields({ 'calendario.2026-12-23': 'day1', 'calendario.2026-12-24': 'day2' });
    expect(mockDocs.get('app')).toMatchObject({ 'calendario.2026-12-23': 'day1', 'calendario.2026-12-24': 'day2' });
  });

  it('un campo a null si toglie, non si scrive come null: il riposo e\' una data che non c\'e\'', async () => {
    await service.patchFields({ 'calendario.2026-12-23': 'day1', 'calendario.2026-12-24': null });
    const doc = mockDocs.get('app');
    expect(doc['calendario.2026-12-23']).toBe('day1');
    // toEqual: dopo vi.resetModules la mock e' un'altra istanza, uguale ma non la stessa.
    expect(doc['calendario.2026-12-24']).toEqual(DELETE_FIELD);
  });

  it('crea il documento se non c\'e\' ancora, senza perdere niente', async () => {
    expect(mockDocs.has('app')).toBe(false);
    await service.patchFields({ 'calendario.2026-12-23': 'day1' });
    expect(mockDocs.get('app')).toMatchObject({ workoutDrafts: {}, calendario: null, 'calendario.2026-12-23': 'day1' });
  });

  it('senza campi non scrive niente', async () => {
    await service.patchFields({});
    expect(mockDocs.has('app')).toBe(false);
  });

  it('dopo la scrittura la lettura successiva riparte dal database: la copia in memoria e\' vecchia', async () => {
    mockDocs.set('app', { calendario: { '2026-12-01': 'day0' } });
    const prima = await service.load();
    expect(prima.calendario).toEqual({ '2026-12-01': 'day0' });
    mockDocs.set('app', { calendario: { '2026-12-01': 'day0', '2026-12-23': 'day1' } });
    await service.patchFields({ 'calendario.2026-12-24': 'day2' });
    const dopo = await service.load();
    expect(dopo.calendario).toMatchObject({ '2026-12-23': 'day1' });
  });
});
