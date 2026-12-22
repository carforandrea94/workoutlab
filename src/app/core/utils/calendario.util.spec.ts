import { describe, expect, it } from 'vitest';
import {
  Calendario, aggiornaBozza, allenamentoDel, applica, celleDelMese, dai, daiAColonna, daiAMolti, domaniDi, giorniDelMese, giorniDellaColonna, indietro, meseDi, meseVicino,
  modificabile, nomeMese, nomeMeseConAnno, normalizzaCalendario, pianificato, riepilogoDelMese, statoDelGiorno, tipoDelGiorno, valoreComune
} from './calendario.util';

/**
 * Il calendario degli allenamenti: data -> giorno della scheda, solo dove ci si
 * allena. Dicembre 2026 comincia di martedi' e oggi e' lunedi' 21.
 */
describe('il calendario degli allenamenti', () => {
  const OGGI = '2026-12-21';
  const nessuno = new Set<string>();
  const cal: Calendario = {
    '2026-12-01': 'day1', '2026-12-03': 'day2', '2026-12-15': 'day1',
    '2026-12-21': 'day0', '2026-12-22': 'day1', '2026-12-24': 'day2', '2026-12-26': 'day3'
  };

  describe('i mesi', () => {
    it('il mese di una data, e quello prima e dopo anche a cavallo dell\'anno', () => {
      expect(meseDi('2026-12-23')).toBe('2026-12');
      expect(meseVicino('2026-12', 1)).toBe('2027-01');
      expect(meseVicino('2027-01', -1)).toBe('2026-12');
      expect(meseVicino('2026-03', 0)).toBe('2026-03');
      expect(meseVicino('boh', 1)).toBe('boh');
    });

    it('il nome in italiano, con la maiuscola', () => {
      expect(nomeMese('2026-12')).toBe('Dicembre');
      expect(nomeMeseConAnno('2027-01')).toBe('Gennaio 2027');
      expect(nomeMese('boh')).toBe('boh');
    });
  });

  describe('le caselle', () => {
    it('dicembre 2026: un vuoto prima (comincia di martedi\'), 31 giorni, tre vuoti dopo: 35 caselle', () => {
      const c = celleDelMese('2026-12');
      expect(c).toHaveLength(35);
      expect(c.slice(0, 3)).toEqual([null, '2026-12-01', '2026-12-02']);
      expect(c[31]).toBe('2026-12-31');
      expect(c.slice(32)).toEqual([null, null, null]);
    });

    it('un mese che comincia di lunedi\' non ha vuoti prima; uno che sconfina in una sesta riga ne ha 42', () => {
      expect(celleDelMese('2026-06')[0]).toBe('2026-06-01');
      expect(celleDelMese('2026-08')).toHaveLength(42);
    });

    it('febbraio di un anno bisestile ha 29 giorni', () => {
      expect(celleDelMese('2028-02').filter(Boolean)).toHaveLength(29);
      expect(celleDelMese('2027-02').filter(Boolean)).toHaveLength(28);
    });

    it('un mese scritto male non ha caselle', () => {
      expect(celleDelMese('')).toEqual([]);
      expect(celleDelMese('2026-1')).toEqual([]);
    });

    it('la colonna di una data e\' il suo giorno della settimana: lunedi\' 21 sta nella colonna 0', () => {
      const c = celleDelMese('2026-12');
      expect(c.indexOf('2026-12-21') % 7).toBe(0);
      expect(c.indexOf('2026-12-27') % 7).toBe(6);
    });
  });

  describe('com\'e\' un giorno', () => {
    it('in programma nel futuro, di oggi, saltato nel passato, di riposo senza voce', () => {
      expect(statoDelGiorno('2026-12-24', OGGI, cal, nessuno)).toBe('in-programma');
      expect(statoDelGiorno(OGGI, OGGI, cal, nessuno)).toBe('oggi');
      expect(statoDelGiorno('2026-12-15', OGGI, cal, nessuno)).toBe('saltato');
      expect(statoDelGiorno('2026-12-23', OGGI, cal, nessuno)).toBe('riposo');
    });

    it('con una seduta salvata e\' fatto, in programma o no: ci si e\' allenati', () => {
      expect(statoDelGiorno('2026-12-01', OGGI, cal, new Set(['2026-12-01']))).toBe('fatto');
      expect(statoDelGiorno('2026-12-02', OGGI, cal, new Set(['2026-12-02']))).toBe('fatto');
      expect(statoDelGiorno(OGGI, OGGI, cal, new Set([OGGI]))).toBe('fatto');
    });

    it('un giorno passato senza voce e senza seduta e\' solo riposo, non un salto', () => {
      expect(statoDelGiorno('2026-12-02', OGGI, cal, nessuno)).toBe('riposo');
    });
  });

  describe('il mese giorno per giorno', () => {
    const mese = giorniDelMese('2026-12', OGGI, cal, new Set(['2026-12-01', '2026-12-03']));

    it('null dove la griglia e\' vuota, il numero e l\'allenamento dove c\'e\'', () => {
      expect(mese[0]).toBeNull();
      expect(mese[1]).toMatchObject({ data: '2026-12-01', numero: 1, stato: 'fatto', dayId: 'day1' });
      expect(mese[23]).toMatchObject({ data: '2026-12-23', numero: 23, stato: 'riposo', dayId: null });
    });

    it('si cambia da oggi in avanti, non il passato', () => {
      expect(mese[1]?.modificabile).toBe(false);
      expect(mese[21]?.modificabile).toBe(true);
      expect(mese[22]?.modificabile).toBe(true);
    });

    it('oggi e\' segnato, e uno solo, qualunque sia lo stato: anche un giorno di riposo', () => {
      expect(mese.filter(g => g?.oggi).map(g => g!.data)).toEqual([OGGI]);
      const senzaAllenamento = giorniDelMese('2026-12', OGGI, {}, nessuno);
      expect(senzaAllenamento[21]).toMatchObject({ data: OGGI, oggi: true, stato: 'riposo' });
    });
  });

  describe('quanti allenamenti nel mese', () => {
    it('i programmati e, fra quelli, i fatti', () => {
      expect(riepilogoDelMese(cal, '2026-12', new Set(['2026-12-01', '2026-12-03']))).toEqual({ programmati: 7, fatti: 2 });
    });

    it('una seduta fuori programma non entra nei fatti: il conto e\' "fatti su programmati"', () => {
      expect(riepilogoDelMese(cal, '2026-12', new Set(['2026-12-02', '2026-12-09']))).toEqual({ programmati: 7, fatti: 0 });
    });

    it('un altro mese non conta', () => {
      expect(riepilogoDelMese(cal, '2027-01', nessuno)).toEqual({ programmati: 0, fatti: 0 });
    });
  });

  describe('un mese pianificato', () => {
    it('lo e\' con almeno un allenamento', () => {
      expect(pianificato(cal, '2026-12')).toBe(true);
      expect(pianificato(cal, '2027-01')).toBe(false);
      expect(pianificato({}, '2026-12')).toBe(false);
    });

    it('un mese di cui sono rimaste solo voci vuote non e\' pianificato', () => {
      expect(pianificato({ '2026-12-05': '' }, '2026-12')).toBe(false);
    });

    it('il prefisso e\' il mese intero: dicembre non confonde "2026-1" con "2026-12"', () => {
      expect(pianificato({ '2026-12-05': 'day0' }, '2026-1')).toBe(false);
    });
  });

  describe('dare un allenamento a un giorno', () => {
    it('da oggi in avanti: la modifica e\' la data e l\'allenamento', () => {
      expect(dai(cal, '2026-12-23', 'day2', OGGI)).toEqual({ '2026-12-23': 'day2' });
      expect(dai(cal, OGGI, 'day3', OGGI)).toEqual({ [OGGI]: 'day3' });
    });

    it('il riposo toglie la voce: null', () => {
      expect(dai(cal, '2026-12-24', null, OGGI)).toEqual({ '2026-12-24': null });
    });

    it('non cambia il passato', () => {
      expect(dai(cal, '2026-12-15', null, OGGI)).toEqual({});
      expect(dai(cal, '2026-12-20', 'day0', OGGI)).toEqual({});
    });

    it('se il giorno e\' gia\' cosi\' non c\'e\' niente da scrivere', () => {
      expect(dai(cal, '2026-12-24', 'day2', OGGI)).toEqual({});
      expect(dai(cal, '2026-12-23', null, OGGI)).toEqual({});
    });

    it('una data che non e\' una data non si tocca', () => {
      expect(dai(cal, 'domani', 'day0', OGGI)).toEqual({});
    });
  });

  describe('dare lo stesso a una colonna', () => {
    it('tutti i martedi\' da oggi in avanti: il 22 e il 29, non l\'1, l\'8 e il 15', () => {
      const m = daiAColonna(cal, '2026-12', 1, 'day1', OGGI);
      // Il 22 e' gia' day1: resta fuori. Il 29 e' nuovo.
      expect(m).toEqual({ '2026-12-29': 'day1' });
    });

    it('il riposo su tutti i giovedi\' toglie solo quelli che hanno un allenamento', () => {
      expect(daiAColonna(cal, '2026-12', 3, null, OGGI)).toEqual({ '2026-12-24': null });
    });

    it('la domenica e\' la colonna 6', () => {
      expect(daiAColonna(cal, '2026-12', 6, 'day0', OGGI)).toEqual({ '2026-12-27': 'day0' });
    });

    it('un mese gia\' passato non cambia', () => {
      expect(daiAColonna(cal, '2026-11', 0, 'day0', OGGI)).toEqual({});
    });
  });

  describe('applicare e tornare indietro', () => {
    it('le modifiche mettono e tolgono voci, e il calendario di prima non si tocca', () => {
      const dopo = applica(cal, { '2026-12-23': 'day2', '2026-12-24': null });
      expect(dopo['2026-12-23']).toBe('day2');
      expect(dopo['2026-12-24']).toBeUndefined();
      expect(cal['2026-12-24']).toBe('day2');
    });

    it('"indietro" dice com\'erano le date prima, e applicato riporta tutto com\'era', () => {
      const m = { '2026-12-23': 'day2', '2026-12-24': null };
      const prima = indietro(cal, m);
      expect(prima).toEqual({ '2026-12-23': null, '2026-12-24': 'day2' });
      expect(applica(applica(cal, m), prima)).toEqual(cal);
    });
  });

  describe('piu\' giorni insieme', () => {
    it('i giorni di una colonna che si possono cambiare: da oggi in avanti', () => {
      expect(giorniDellaColonna('2026-12', 1, OGGI)).toEqual(['2026-12-22', '2026-12-29']);
      expect(giorniDellaColonna('2026-12', 0, OGGI)).toEqual(['2026-12-21', '2026-12-28']);
      expect(giorniDellaColonna('2026-11', 0, OGGI)).toEqual([]);
    });

    it('lo stesso allenamento a piu\' giorni: solo quelli che cambiano e che si possono cambiare', () => {
      expect(daiAMolti(cal, ['2026-12-22', '2026-12-23', '2026-12-15'], 'day1', OGGI)).toEqual({ '2026-12-23': 'day1' });
      expect(daiAMolti(cal, ['2026-12-22', '2026-12-24'], null, OGGI)).toEqual({ '2026-12-22': null, '2026-12-24': null });
    });

    it('cosa hanno in comune: l\'allenamento di tutti, il riposo di tutti, o niente se sono diversi', () => {
      expect(valoreComune(cal, ['2026-12-22', '2026-12-22'])).toBe('day1');
      expect(valoreComune(cal, ['2026-12-23', '2026-12-25'])).toBeNull();
      expect(valoreComune(cal, ['2026-12-22', '2026-12-23'])).toBeUndefined();
      expect(valoreComune(cal, [])).toBeUndefined();
    });
  });

  describe('la bozza, prima di salvare', () => {
    it('tiene quello che si e\' deciso rispetto al salvato, una data alla volta', () => {
      const a = aggiornaBozza(cal, {}, { '2026-12-23': 'day2' });
      expect(a).toEqual({ '2026-12-23': 'day2' });
      expect(aggiornaBozza(cal, a, { '2026-12-24': null })).toEqual({ '2026-12-23': 'day2', '2026-12-24': null });
    });

    it('una data tornata com\'era salvata esce dalla bozza: non e\' una modifica', () => {
      const a = aggiornaBozza(cal, {}, { '2026-12-23': 'day2', '2026-12-24': null });
      expect(aggiornaBozza(cal, a, { '2026-12-23': null })).toEqual({ '2026-12-24': null });
      expect(aggiornaBozza(cal, a, { '2026-12-24': 'day2' })).toEqual({ '2026-12-23': 'day2' });
    });

    it('cambiare di nuovo la stessa data sostituisce, non somma', () => {
      const a = aggiornaBozza(cal, {}, { '2026-12-23': 'day2' });
      expect(aggiornaBozza(cal, a, { '2026-12-23': 'day3' })).toEqual({ '2026-12-23': 'day3' });
    });

    it('la bozza di prima non si tocca', () => {
      const a = { '2026-12-23': 'day2' };
      aggiornaBozza(cal, a, { '2026-12-24': null });
      expect(a).toEqual({ '2026-12-23': 'day2' });
    });
  });

  describe('quello che arriva dal database', () => {
    it('solo date valide e allenamenti scritti', () => {
      expect(normalizzaCalendario({ '2026-12-23': 'day2', '23/12': 'day1', '2026-12-24': '', '2026-12-25': 5 }))
        .toEqual({ '2026-12-23': 'day2' });
    });

    it('niente, o qualcosa che non e\' una mappa, e\' un calendario vuoto', () => {
      expect(normalizzaCalendario(null)).toEqual({});
      expect(normalizzaCalendario(undefined)).toEqual({});
      expect(normalizzaCalendario('boh')).toEqual({});
    });
  });

  describe('allenamento o riposo, per la dieta', () => {
    it('con un allenamento in programma e\' un giorno di allenamento, e dice quale', () => {
      expect(tipoDelGiorno(cal, OGGI, nessuno)).toEqual({ tipo: 'allenamento', dayId: 'day0', motivo: 'in-programma' });
    });

    it('in un mese pianificato, un giorno senza voce e\' di riposo', () => {
      expect(tipoDelGiorno(cal, '2026-12-23', nessuno)).toEqual({ tipo: 'riposo', dayId: null, motivo: 'riposo' });
    });

    it('ma se in quel giorno c\'e\' una seduta salvata ci si e\' allenati: allenamento, fuori programma', () => {
      expect(tipoDelGiorno(cal, '2026-12-23', new Set(['2026-12-23']))).toEqual({ tipo: 'allenamento', dayId: null, motivo: 'fuori-programma' });
    });

    it('in un mese senza allenamenti in calendario e\' sempre riposo, nemmeno una seduta salvata lo cambia', () => {
      const riposo = { tipo: 'riposo', dayId: null, motivo: 'senza-calendario' };
      expect(tipoDelGiorno(cal, '2027-01-05', nessuno)).toEqual(riposo);
      expect(tipoDelGiorno(cal, '2027-01-05', new Set(['2027-01-05']))).toEqual(riposo);
      expect(tipoDelGiorno({}, OGGI, nessuno)).toEqual(riposo);
    });

    it('basta un allenamento nel mese perche\' valgano le regole del calendario: il motivo non e\' piu\' "senza calendario"', () => {
      expect(tipoDelGiorno({ '2027-01-10': 'day0' }, '2027-01-05', nessuno)?.motivo).toBe('riposo');
    });

    it('una data che non e\' una data non da\' consiglio', () => {
      expect(tipoDelGiorno(cal, 'oggi', nessuno)).toBeNull();
    });

    it('il giorno dopo, anche a cavallo del mese', () => {
      expect(domaniDi('2026-12-21')).toBe('2026-12-22');
      expect(domaniDi('2026-12-31')).toBe('2027-01-01');
    });
  });

  describe('chi si puo\' cambiare', () => {
    it('da oggi in avanti, e solo con date vere', () => {
      expect(modificabile('2026-12-21', OGGI)).toBe(true);
      expect(modificabile('2026-12-20', OGGI)).toBe(false);
      expect(modificabile('boh', OGGI)).toBe(false);
      expect(allenamentoDel(cal, '2026-12-22')).toBe('day1');
      expect(allenamentoDel(cal, '2026-12-23')).toBeNull();
    });
  });
});
