import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock condivisa: vedi src/test-support/firestore-mock.ts.
vi.mock('firebase/firestore', async () => (await import('../../test-support/firestore-mock')).firestoreMock);

import { mockDocs } from '../../test-support/firestore-mock';
import type { ProtocolService } from './protocol.service';

/**
 * Nell'ON/OFF il protocollo porta con se' quale piano vale nei giorni di
 * allenamento e quale in quelli di riposo: arrivano da Firestore come sono stati
 * scritti, "nessuno" (null) compreso, che non e' "non scelto" (assente).
 */
describe('ProtocolService — i piani dell\'allenamento e del riposo', () => {
  let service: ProtocolService;

  beforeEach(async () => {
    mockDocs.clear();
    // Vedi workout-sessions.service.spec: il servizio va ricaricato dopo la mock.
    vi.resetModules();
    const { ProtocolService } = await import('./protocol.service');
    service = new ProtocolService({ db: {} } as any, { run: (p: Promise<any>) => p } as any, { currentUser: () => ({ uid: 'u1' }) } as any);
    mockDocs.set('p1', {
      name: 'P', status: 'active', updatedAt: '2026-01-01T00:00:00.000Z',
      diet: [{ id: 'a', name: 'Giorno ON', meals: [] }, { id: 'b', name: 'Giorno OFF', meals: [] }]
    });
  });

  it('si scrivono nel protocollo e tornano com\'erano', async () => {
    await service.update('p1', { dietType: 'onoff', dietTrainingPlanId: 'b', dietRestPlanId: 'a' });
    const letto = await service.get('p1');
    expect(letto).toMatchObject({ dietType: 'onoff', dietTrainingPlanId: 'b', dietRestPlanId: 'a' });
  });

  it('"nessuno" resta null: non e\' lo stesso di non averlo scelto', async () => {
    await service.update('p1', { dietTrainingPlanId: 'a', dietRestPlanId: null });
    const letto = await service.get('p1');
    expect(letto!.dietRestPlanId).toBeNull();
    expect(letto!.dietTrainingPlanId).toBe('a');
  });

  it('un protocollo che non li ha scelti non li ha: si leggono dai nomi', async () => {
    const letto = await service.get('p1');
    expect(letto!.dietTrainingPlanId).toBeUndefined();
    expect(letto!.dietRestPlanId).toBeUndefined();
  });

  it('salvare senza toccarli non cancella quelli di prima', async () => {
    await service.update('p1', { dietTrainingPlanId: 'b' });
    await service.update('p1', { name: 'Nuovo nome', dietTrainingPlanId: undefined, dietRestPlanId: undefined });
    const letto = await service.get('p1');
    expect(letto!.name).toBe('Nuovo nome');
    expect(letto!.dietTrainingPlanId).toBe('b');
  });

  it('la scrittura avvisa chi tiene in memoria il protocollo attivo', async () => {
    const avvisi = vi.fn();
    service.changed$.subscribe(avvisi);
    await service.update('p1', { dietRestPlanId: 'b' });
    expect(avvisi).toHaveBeenCalledTimes(1);
  });
});
