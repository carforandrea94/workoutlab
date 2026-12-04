import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { CorpoMisureComponent } from './corpo-misure.component';
import { GruppoCorpo } from '../../core/utils/corpo-misure.util';
import { MeasurementKey } from '../../models/measurement.model';
import { Sex } from '../../core/models/user.model';

/**
 * Il corpo di fronte o di schiena con un pallino per ogni misura del gruppo: toccarne uno
 * apre la misura, e il corpo gira da solo dove la misura scelta si vede.
 */
describe('CorpoMisureComponent', () => {
  function monta(dati: { sesso?: Sex; gruppo?: GruppoCorpo; chiaro?: boolean; ultimi?: Partial<Record<MeasurementKey, string>>; scelta?: MeasurementKey | null } = {}) {
    const fixture = TestBed.createComponent(CorpoMisureComponent);
    const ref = fixture.componentRef;
    ref.setInput('sesso', dati.sesso ?? 'm');
    ref.setInput('gruppo', dati.gruppo ?? 'centimetri');
    if (dati.chiaro !== undefined) ref.setInput('chiaro', dati.chiaro);
    if (dati.ultimi) ref.setInput('ultimi', dati.ultimi);
    if (dati.scelta !== undefined) ref.setInput('scelta', dati.scelta);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const tutti = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    const q = (sel: string) => root.querySelector<HTMLElement>(sel);
    const pallini = () => tutti('button.corpo-pin').map(b => b.getAttribute('aria-label')!.split(',')[0]);
    const aperti: MeasurementKey[] = [];
    fixture.componentInstance.apri.subscribe(k => aperti.push(k));
    const imposta = (nome: string, valore: unknown) => { ref.setInput(nome, valore); fixture.detectChanges(); };
    const lato = (nome: 'Fronte' | 'Retro') => tutti('.corpo-lati button').find(b => b.textContent!.trim() === nome)!;
    return { fixture, root, tutti, q, pallini, aperti, imposta, lato, c: fixture.componentInstance };
  }

  it('centimetri, davanti: un pallino per vita, fianchi, torace, spalle, bicipiti e quadricipiti', () => {
    const { pallini } = monta();
    expect(pallini()).toEqual(['Vita', 'Fianchi', 'Torace', 'Spalle', 'Bicipite Dx', 'Bicipite Sx', 'Quadricipite Dx', 'Quadricipite Sx']);
  });

  it('pliche: parte davanti (addominale, iliaca, pettorale, quadricipite); le altre sono dietro', () => {
    const { pallini, lato, fixture } = monta({ gruppo: 'pliche' });
    expect(pallini()).toEqual(['Plica addominale', 'Plica iliaca', 'Plica pettorale', 'Plica quadricipite']);
    lato('Retro').click();
    fixture.detectChanges();
    expect(pallini()).toEqual(['Plica tricipite', 'Plica sottoscapolare', 'Plica lombare']);
  });

  it('di schiena i centimetri hanno solo vita, fianchi, torace e spalle', () => {
    const { pallini, lato, fixture } = monta();
    lato('Retro').click();
    fixture.detectChanges();
    expect(pallini()).toEqual(['Vita', 'Fianchi', 'Torace', 'Spalle']);
  });

  it('toccare un pallino dice quale misura', () => {
    const { tutti, aperti } = monta();
    tutti('button.corpo-pin').find(b => b.getAttribute('aria-label')!.startsWith('Torace'))!.click();
    tutti('button.corpo-pin').find(b => b.getAttribute('aria-label')!.startsWith('Quadricipite Sx'))!.click();
    expect(aperti).toEqual(['cmTorace', 'cmQuadricipiteSx']);
  });

  it('il pallino e\' pieno e dice il valore se la misura c\'e\', altrimenti e\' vuoto e dice che non c\'e\' niente', () => {
    const { tutti } = monta({ ultimi: { cmVita: '99,5', cmTorace: '112' } });
    const pin = (nome: string) => tutti('button.corpo-pin').find(b => b.getAttribute('aria-label')!.startsWith(nome))!;
    expect(pin('Vita').classList.contains('pieno')).toBe(true);
    expect(pin('Vita').getAttribute('aria-label')).toBe('Vita, 99,5 cm. Apri');
    expect(pin('Vita').querySelector('.corpo-chip')!.textContent!.trim()).toBe('Vita · 99,5 cm');
    expect(pin('Fianchi').classList.contains('pieno')).toBe(false);
    expect(pin('Fianchi').getAttribute('aria-label')).toBe('Fianchi, nessun dato. Apri');
    expect(pin('Fianchi').querySelector('.corpo-chip')!.textContent!.trim()).toBe('Fianchi · —');
  });

  it('sulle pliche l\'unita\' e\' mm', () => {
    const { tutti } = monta({ gruppo: 'pliche', ultimi: { plicaAddominale: '21' } });
    expect(tutti('button.corpo-pin')[0].getAttribute('aria-label')).toBe('Plica addominale, 21 mm. Apri');
  });

  it('la misura scelta e\' evidenziata (aria-pressed), le altre no', () => {
    const { tutti } = monta({ scelta: 'cmFianchi' });
    expect(tutti('button.corpo-pin').filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.getAttribute('aria-label')!.split(',')[0])).toEqual(['Fianchi']);
    expect(tutti('button.corpo-pin.scelto').length).toBe(1);
  });

  it('la misura scelta ha il suo segno ben visibile: la fettuccia piena, o la piega piu\' spessa', () => {
    const cm = monta({ scelta: 'cmVita' });
    expect(cm.tutti('g.corpo-nz').length).toBe(8);
    expect(cm.tutti('g.corpo-nz.scelto').length).toBe(1);
    const pl = monta({ gruppo: 'pliche', scelta: 'plicaIliaca' });
    expect(pl.tutti('line.corpo-pinza.scelto').length).toBe(1);
    expect(pl.tutti('line.corpo-pinza').length).toBe(4);
  });

  it('la plica lombare non ha nessun segno: non ha un punto standard', () => {
    const { tutti, lato, fixture } = monta({ gruppo: 'pliche' });
    lato('Retro').click();
    fixture.detectChanges();
    expect(tutti('button.corpo-pin').length).toBe(3);
    expect(tutti('line.corpo-pinza').length).toBe(2);
  });

  it('scegliere dall\'esterno una misura che sta dietro gira il corpo; una davanti lo riporta davanti', () => {
    const { c, imposta, lato } = monta({ gruppo: 'pliche', scelta: 'plicaAddominale' });
    expect(c.lato()).toBe('f');
    imposta('scelta', 'plicaTricipite');
    expect(c.lato()).toBe('b');
    expect(lato('Retro').getAttribute('aria-pressed')).toBe('true');
    expect(lato('Fronte').getAttribute('aria-pressed')).toBe('false');
    imposta('scelta', 'plicaPettorale');
    expect(c.lato()).toBe('f');
  });

  it('una misura che si vede da tutti e due i lati non gira il corpo', () => {
    const { c, lato, fixture, imposta } = monta({ scelta: 'cmVita' });
    lato('Retro').click();
    fixture.detectChanges();
    imposta('scelta', 'cmTorace');
    expect(c.lato()).toBe('b');
  });

  it('i centimetri si vedono anche di schiena: cambiando gruppo, il corpo resta dov\'e\'', () => {
    const { c, imposta } = monta({ gruppo: 'pliche', scelta: 'plicaTricipite' });
    expect(c.lato()).toBe('b');
    imposta('scelta', null);
    imposta('gruppo', 'centimetri');
    // I centimetri si vedono anche di schiena: resta dove e'.
    expect(c.lato()).toBe('b');
  });

  it('Fronte e Retro hanno aria-pressed e cambiano l\'immagine', () => {
    const { q, lato, fixture } = monta();
    expect(q('img.corpo-img')!.getAttribute('src')).toBe('corpo/uomo-fronte-scuro.webp');
    expect(lato('Fronte').getAttribute('aria-pressed')).toBe('true');
    lato('Retro').click();
    fixture.detectChanges();
    expect(q('img.corpo-img')!.getAttribute('src')).toBe('corpo/uomo-retro-scuro.webp');
    expect(lato('Retro').getAttribute('aria-pressed')).toBe('true');
  });

  it('l\'immagine segue il sesso e il tema, e ha un testo alternativo', () => {
    const a = monta({ sesso: 'f', chiaro: true });
    expect(a.q('img.corpo-img')!.getAttribute('src')).toBe('corpo/donna-fronte-chiaro.webp');
    expect(a.q('img.corpo-img')!.getAttribute('alt')).toBe('Atleta donna, visto di fronte');
    const b = monta({ sesso: 'm', chiaro: false });
    expect(b.q('img.corpo-img')!.getAttribute('alt')).toBe('Atleta uomo, visto di fronte');
    b.lato('Retro').click();
    b.fixture.detectChanges();
    expect(b.q('img.corpo-img')!.getAttribute('alt')).toBe('Atleta uomo, visto di schiena');
  });

  it('Dx e Sx sono quelli della persona e si scambiano di schiena', () => {
    const { tutti, lato, fixture } = monta();
    const et = () => tutti('.corpo-lato-et').map(e => e.textContent!.trim());
    expect(et()).toEqual(['Dx', 'Sx']);
    lato('Retro').click();
    fixture.detectChanges();
    expect(et()).toEqual(['Sx', 'Dx']);
  });

  it('Ingrandisci porta il riquadro a 1,7 volte e il tasto diventa Intero; ancora, torna a 1', () => {
    const { q, tutti, fixture } = monta();
    const tasto = () => tutti('.corpo-guida .corpo-lati button').find(b => /Ingrandisci|Intero/.test(b.textContent!))!;
    expect(tasto().textContent!.trim()).toBe('Ingrandisci');
    expect(tasto().getAttribute('aria-pressed')).toBe('false');
    expect(q('.corpo-fig')!.style.getPropertyValue('--z')).toBe('1');
    tasto().click();
    fixture.detectChanges();
    expect(tasto().textContent!.trim()).toBe('Intero');
    expect(tasto().getAttribute('aria-pressed')).toBe('true');
    expect(q('.corpo-fig')!.style.getPropertyValue('--z')).toBe('1.7');
    tasto().click();
    fixture.detectChanges();
    expect(q('.corpo-fig')!.style.getPropertyValue('--z')).toBe('1');
  });

  it('i pallini sono a posizione percentuale e i segni nelle unita\' dell\'SVG', () => {
    const { tutti, q } = monta();
    const vita = tutti('button.corpo-pin')[0];
    expect(vita.style.getPropertyValue('--x')).toBe('37.7%');
    expect(vita.style.getPropertyValue('--y')).toBe('40%');
    expect(q('svg.corpo-segni')!.getAttribute('viewBox')).toBe('0 0 1365 2048');
  });

  it('i pallini vicini al bordo aprono l\'etichetta verso il centro', () => {
    const { tutti } = monta();
    const per = (n: string) => tutti('button.corpo-pin').find(b => b.getAttribute('aria-label')!.startsWith(n))!;
    expect(per('Spalle').classList.contains('ch-sin')).toBe(true);
    expect(per('Bicipite Sx').classList.contains('ch-des')).toBe(true);
    expect(per('Torace').classList.contains('ch-sin')).toBe(true);
  });

  it('per chi non vede il disegno: il gruppo ha un nome e il suggerimento dice di toccare', () => {
    const { q } = monta();
    expect(q('.corpo-palco')!.getAttribute('role')).toBe('group');
    expect(q('.corpo-palco')!.getAttribute('aria-label')).toContain('La lista sotto ha le stesse misure');
    expect(q('.corpo-suggerimento')!.textContent!.trim()).toBe('Tocca un punto');
  });
});
