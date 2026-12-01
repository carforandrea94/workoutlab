import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock condivisa: vedi src/test-support/firestore-mock.ts per il perche' non
// puo' vivere qui dentro (isolate: false condivide i moduli fra i file).
vi.mock('firebase/firestore', async () => (await import('../../test-support/firestore-mock')).firestoreMock);

import { contatori, mockDocs } from '../../test-support/firestore-mock';

import type { WorkoutSessionsService } from './workout-sessions.service';
import type { WorkoutSession } from '../models/workout.model';

describe('WorkoutSessionsService.moveSession', () => {
  let service: WorkoutSessionsService;

  const baseSession: WorkoutSession = {
    dayId: 'day1',
    dayLabel: 'Giorno ON',
    date: '2026-07-01',
    exercises: [{ name: 'Squat', sets: [{ load: '100', reps: '8', done: true }] }]
  };

  beforeEach(async () => {
    mockDocs.clear();
    // I moduli sono condivisi fra i file di test (isolate: false): se un altro
    // file ha gia' caricato questo servizio, il servizio ha gia' legato le
    // funzioni VERE di firebase/firestore e la mock non lo raggiungerebbe —
    // fallimento a intermittenza, dipendente dall'ordine dei file. Ricaricarlo
    // qui, dopo la registrazione della mock, lo lega alla mock.
    vi.resetModules();
    const { WorkoutSessionsService } = await import('./workout-sessions.service');
    const fbStub = { db: {} } as any;
    const authStub = { currentUser: () => ({ uid: 'u1' }) } as any;
    const zoneFixStub = { run: (p: Promise<any>) => p } as any;
    service = new WorkoutSessionsService(fbStub, authStub, zoneFixStub);
  });

  it('con la stessa data, aggiorna il documento esistente senza cambiare id', async () => {
    mockDocs.set('day1_2026-07-01', { ...baseSession });

    const result = await service.moveSession(baseSession, 'day1_2026-07-01', '2026-07-01');

    expect(result).toBe('ok');
    expect(mockDocs.get('day1_2026-07-01')).toMatchObject({ date: '2026-07-01', dayId: 'day1' });
    expect(mockDocs.has('day1_2026-07-05')).toBe(false);
  });

  it('con una data diversa senza collisione, scrive il nuovo documento ed elimina quello vecchio', async () => {
    mockDocs.set('day1_2026-07-01', { ...baseSession });

    const result = await service.moveSession(baseSession, 'day1_2026-07-01', '2026-07-05');

    expect(result).toBe('ok');
    expect(mockDocs.get('day1_2026-07-05')).toMatchObject({ date: '2026-07-05', dayId: 'day1' });
    expect(mockDocs.has('day1_2026-07-01')).toBe(false);
  });

  it('blocca lo spostamento se esiste gia\' una seduta nella data di destinazione, senza scrivere ne\' cancellare nulla', async () => {
    mockDocs.set('day1_2026-07-01', { ...baseSession });
    mockDocs.set('day1_2026-07-05', { ...baseSession, date: '2026-07-05', exercises: [] });

    const result = await service.moveSession(baseSession, 'day1_2026-07-01', '2026-07-05');

    expect(result).toBe('collision');
    expect(mockDocs.get('day1_2026-07-01')).toMatchObject({ date: '2026-07-01' });
    expect(mockDocs.get('day1_2026-07-05')).toMatchObject({ exercises: [] });
  });
});

describe('WorkoutSessionsService.listAll', () => {
  let service: WorkoutSessionsService;

  beforeEach(async () => {
    mockDocs.clear();
    vi.resetModules();
    const { WorkoutSessionsService } = await import('./workout-sessions.service');
    service = new WorkoutSessionsService(
      { db: {} } as any,
      { currentUser: () => ({ uid: 'u1' }) } as any,
      { run: (p: Promise<any>) => p } as any
    );
  });

  it('un documento estraneo nella collezione non porta giu\' tutto lo storico', async () => {
    // E' successo davvero: un documento senza `exercises` faceva esplodere la
    // reduce che conta le serie, e la pagina mostrava "Errore nel caricamento"
    // come se non ci fosse piu' niente salvato.
    mockDocs.set('day1_2026-09-14', {
      dayId: 'day1', dayLabel: 'Petto', date: '2026-09-14',
      exercises: [{ name: 'Panca', sets: [{ load: '36', reps: '10', done: true }] }]
    });
    mockDocs.set('zz_probe', { probe: true });

    const rows = await service.listAll();

    expect(rows.map(r => r.id)).toEqual(['day1_2026-09-14']);
    expect(() => rows[0].session.exercises.reduce((n, ex) => n + ex.sets.length, 0)).not.toThrow();
  });

  it('una seduta incompleta ma datata resta nell\'elenco, vuota', async () => {
    // Con la data si puo' collocare e mostrare: meglio visibile e cancellabile
    // che nascosta senza spiegazioni.
    mockDocs.set('day9_2026-09-10', { date: '2026-09-10' });

    const rows = await service.listAll();

    expect(rows.length).toBe(1);
    expect(rows[0].session.exercises).toEqual([]);
  });
});

/**
 * Le tessere di Progressi chiedono tutte le sedute nello stesso momento. Ogni
 * documento letto si paga: una lettura sola, condivisa, invece di una per tessera.
 */
describe('WorkoutSessionsService.listAll — una lettura per tutti quelli che la chiedono insieme', () => {
  let service: WorkoutSessionsService;

  const seduta = (dayId: string, date: string): WorkoutSession => ({
    dayId, dayLabel: dayId, date,
    exercises: [{ name: 'Squat', sets: [{ load: '100', reps: '8', done: true }] }]
  });

  beforeEach(async () => {
    mockDocs.clear();
    vi.resetModules();
    const { WorkoutSessionsService } = await import('./workout-sessions.service');
    service = new WorkoutSessionsService(
      { db: {} } as any,
      { currentUser: () => ({ uid: 'u1' }) } as any,
      { run: (p: Promise<any>) => p } as any
    );
    contatori.getDocs = 0;
  });

  it('tre richieste insieme leggono la raccolta una volta sola, e tutte ricevono le sedute', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    mockDocs.set('d2_2026-09-02', seduta('d2', '2026-09-02'));
    const [a, b, c] = await Promise.all([service.listAll(), service.listAll(), service.listAll()]);
    expect(contatori.getDocs).toBe(1);
    for (const r of [a, b, c]) expect(r.map(x => x.id)).toEqual(['d2_2026-09-02', 'd1_2026-09-01']);
  });

  it('a lettura finita la richiesta dopo rilegge: si vede quello che e\' cambiato', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    expect((await service.listAll()).length).toBe(1);
    mockDocs.set('d2_2026-09-02', seduta('d2', '2026-09-02'));
    expect((await service.listAll()).length).toBe(2);
    expect(contatori.getDocs).toBe(2);
  });

  it('chi ordina il proprio elenco sul posto non cambia quello degli altri', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    mockDocs.set('d2_2026-09-02', seduta('d2', '2026-09-02'));
    const [a, b] = await Promise.all([service.listAll(), service.listAll()]);
    a.reverse();
    expect(b.map(x => x.id)).toEqual(['d2_2026-09-02', 'd1_2026-09-01']);
  });

  it('una seduta salvata mentre una lettura e\' in corso: chi chiede dopo la vede', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    const prima = service.listAll();
    const salvata = service.save(seduta('d2', '2026-09-02'));
    const dopo = service.listAll();
    await salvata;
    // Dopo il salvataggio la lettura e' nuova, e include la seduta.
    expect((await service.listAll()).map(x => x.id)).toContain('d2_2026-09-02');
    await prima;
    await dopo;
  });

  it('un\'eliminazione mentre una lettura e\' in corso: chi chiede dopo non eredita la lettura vecchia', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    mockDocs.set('d2_2026-09-02', seduta('d2', '2026-09-02'));
    const prima = service.listAll();
    const eliminata = service.delete('d1_2026-09-01');
    const dopo = service.listAll();
    await Promise.all([prima, eliminata]);
    expect(contatori.getDocs).toBe(2);
    expect((await dopo).map(x => x.id)).toEqual(['d2_2026-09-02']);
  });

  it('dopo un\'eliminazione la richiesta successiva rilegge', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    mockDocs.set('d2_2026-09-02', seduta('d2', '2026-09-02'));
    await service.listAll();
    await service.delete('d1_2026-09-01');
    expect((await service.listAll()).map(x => x.id)).toEqual(['d2_2026-09-02']);
  });

  it('dopo uno spostamento la richiesta successiva rilegge', async () => {
    mockDocs.set('d1_2026-09-01', seduta('d1', '2026-09-01'));
    await service.listAll();
    await service.moveSession(seduta('d1', '2026-09-01'), 'd1_2026-09-01', '2026-09-03');
    expect((await service.listAll()).map(x => x.id)).toEqual(['d1_2026-09-03']);
  });
});
