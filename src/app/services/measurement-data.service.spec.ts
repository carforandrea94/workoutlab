import { vi, describe, it, expect, beforeEach } from 'vitest';

// Mock condivisa: vedi src/test-support/firestore-mock.ts per il perche' non
// puo' vivere qui dentro (isolate: false condivide i moduli fra i file).
vi.mock('firebase/firestore', async () => (await import('../../test-support/firestore-mock')).firestoreMock);

import { contatori, mockDocs } from '../../test-support/firestore-mock';

import type { MeasurementDataService } from './measurement-data.service';

/**
 * I moduli sono condivisi fra i file di test (isolate: false): se un altro file
 * ha gia' caricato questo servizio, il servizio ha gia' legato le funzioni VERE
 * di firebase/firestore e la mock non lo raggiungerebbe — fallimento a
 * intermittenza, dipendente dall'ordine dei file. Ricaricarlo qui, dopo la
 * registrazione della mock, lo lega alla mock.
 */
async function makeService(): Promise<MeasurementDataService> {
  vi.resetModules();
  const { MeasurementDataService } = await import('./measurement-data.service');
  return new MeasurementDataService(
    { db: {} } as any,
    { currentUser: () => ({ uid: 'u1' }) } as any,
    {} as any,
    { run: (p: Promise<any>) => p } as any
  );
}

describe('MeasurementDataService.moveCategoryEntry', () => {
  let service: MeasurementDataService;

  beforeEach(async () => {
    mockDocs.clear();
    service = await makeService();
  });

  it('sposta i campi della categoria in una nuova data senza collisioni, pulendo l\'origine', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80', cmVita: '90' });

    const result = await service.moveCategoryEntry('peso', '2026-07-01', '2026-07-05', { peso: '80' });

    expect(result).toBe('ok');
    expect(mockDocs.get('2026-07-05')).toMatchObject({ peso: '80' });
    expect(mockDocs.get('2026-07-01')).toMatchObject({ peso: null, cmVita: '90' });
  });

  it('blocca lo spostamento se la data di destinazione ha gia\' valori della stessa categoria', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });
    mockDocs.set('2026-07-05', { date: '2026-07-05', peso: '82' });

    const result = await service.moveCategoryEntry('peso', '2026-07-01', '2026-07-05', { peso: '80' });

    expect(result).toBe('collision');
    expect(mockDocs.get('2026-07-01')).toMatchObject({ peso: '80' });
    expect(mockDocs.get('2026-07-05')).toMatchObject({ peso: '82' });
  });

  it('elimina la voce di origine se resta senza valori in nessuna categoria dopo lo spostamento', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });

    await service.moveCategoryEntry('peso', '2026-07-01', '2026-07-05', { peso: '80' });

    expect(mockDocs.has('2026-07-01')).toBe(false);
  });

  it('con la stessa data, aggiorna solo i campi della categoria senza toccare le altre', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80', cmVita: '90' });

    const result = await service.moveCategoryEntry('peso', '2026-07-01', '2026-07-01', { peso: '81' });

    expect(result).toBe('ok');
    expect(mockDocs.get('2026-07-01')).toMatchObject({ peso: '81', cmVita: '90' });
  });
});

describe('MeasurementDataService.parseMeasureValue', () => {
  let service: MeasurementDataService;

  beforeEach(async () => {
    service = await makeService();
  });

  it('interpreta la virgola italiana come separatore decimale', () => {
    expect(service.parseMeasureValue('109,5')).toBe(109.5);
    expect(service.parseMeasureValue('110,9')).toBe(110.9);
  });

  it('funziona anche con valori gia\' col punto come separatore', () => {
    expect(service.parseMeasureValue('109.5')).toBe(109.5);
  });

  it('restituisce null per valori nulli, vuoti o non numerici', () => {
    expect(service.parseMeasureValue(null)).toBeNull();
    expect(service.parseMeasureValue(undefined)).toBeNull();
    expect(service.parseMeasureValue('')).toBeNull();
    expect(service.parseMeasureValue('abc')).toBeNull();
  });

  it('la differenza tra due valori con virgola mantiene la precisione decimale', () => {
    const diff = service.parseMeasureValue('109,5')! - service.parseMeasureValue('110,9')!;
    expect(Math.round(diff * 10) / 10).toBe(-1.4);
  });
});

describe('MeasurementDataService.formatMeasureNumber', () => {
  let service: MeasurementDataService;

  beforeEach(async () => {
    service = await makeService();
  });

  it('mostra i decimali con la virgola italiana', () => {
    expect(service.formatMeasureNumber(-1.4)).toBe('-1,4');
    expect(service.formatMeasureNumber(2.3)).toBe('2,3');
  });

  it('non aggiunge decimali superflui per i numeri interi', () => {
    expect(service.formatMeasureNumber(3)).toBe('3');
    expect(service.formatMeasureNumber(-2)).toBe('-2');
  });
});

/**
 * Non tutte le voci hanno tutti i campi: si pesa un giorno e si misurano le
 * pliche un altro. L'ultimo valore di un campo viene dalla voce piu' recente
 * che LO ha, e dice di quando e'.
 */
describe('ultimiValori', () => {
  const voce = (date: string, parti: Record<string, string | null>): any => ({ date, ...parti });

  async function ultimi(history: any[]) {
    vi.resetModules();
    const { ultimiValori } = await import('./measurement-data.service');
    return ultimiValori(history);
  }

  it('prende per ogni campo il valore della voce piu\' recente che ce l\'ha, con la sua data', async () => {
    const r = await ultimi([
      voce('2026-10-14', { peso: '82', plicaAddominale: null }),
      voce('2026-10-03', { peso: '83', plicaAddominale: '14' })
    ]);
    expect(r.peso).toEqual({ value: '82', date: '2026-10-14' });
    // La plica e' di undici giorni prima: e' quella l'ultima volta che e' stata misurata.
    expect(r.plicaAddominale).toEqual({ value: '14', date: '2026-10-03' });
  });

  it('un campo mai misurato non c\'e\'', async () => {
    const r = await ultimi([voce('2026-10-14', { peso: '82' })]);
    expect(r.cmVita).toBeUndefined();
  });

  it('uno storico vuoto non ha niente', async () => {
    expect(await ultimi([])).toEqual({});
  });

  it('un valore vuoto non conta come misurato', async () => {
    const r = await ultimi([voce('2026-10-14', { peso: '' }), voce('2026-10-03', { peso: '83' })]);
    expect(r.peso).toEqual({ value: '83', date: '2026-10-03' });
  });
});

/**
 * Progressi e Misure chiedono lo storico piu' volte nello stesso momento (la
 * tessera della forma, il bilancio, "ultimi valori"): una lettura sola.
 */
describe('MeasurementDataService.loadHistory — una lettura per tutti quelli che la chiedono insieme', () => {
  let service: MeasurementDataService;

  beforeEach(async () => {
    mockDocs.clear();
    service = await makeService();
    contatori.getDocs = 0;
  });

  it('piu\' richieste insieme, anche indirette, leggono lo storico una volta sola', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });
    mockDocs.set('2026-07-05', { date: '2026-07-05', peso: '79' });
    const [a, b, ultimi] = await Promise.all([service.loadHistory(), service.loadHistory(), service.getLastValues()]);
    expect(contatori.getDocs).toBe(1);
    expect(a.map(e => e.date)).toEqual(['2026-07-05', '2026-07-01']);
    expect(b.map(e => e.date)).toEqual(['2026-07-05', '2026-07-01']);
    expect(ultimi.peso).toBe('79');
  });

  it('dopo una misura salvata la richiesta successiva rilegge e la vede', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });
    expect((await service.loadHistory()).length).toBe(1);
    await service.saveCategoryToday('peso', { peso: '78' });
    const dopo = await service.loadHistory();
    expect(dopo.length).toBe(2);
  });

  it('una misura salvata mentre lo storico si sta leggendo: chi chiede dopo non eredita la lettura vecchia', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });
    const prima = service.loadHistory();
    const salvata = service.saveCategoryToday('peso', { peso: '78' });
    const dopo = service.loadHistory();
    await Promise.all([prima, salvata]);
    expect(contatori.getDocs).toBe(2);
    expect((await dopo).length).toBe(2);
  });

  it('dopo un\'eliminazione o uno spostamento la richiesta successiva rilegge', async () => {
    mockDocs.set('2026-07-01', { date: '2026-07-01', peso: '80' });
    mockDocs.set('2026-07-05', { date: '2026-07-05', peso: '79' });
    await service.loadHistory();
    await service.deleteEntry('2026-07-01');
    expect((await service.loadHistory()).map(e => e.date)).toEqual(['2026-07-05']);
    await service.moveCategoryEntry('peso', '2026-07-05', '2026-07-09', { peso: '79' });
    expect((await service.loadHistory()).map(e => e.date)).toEqual(['2026-07-09']);
  });
});
