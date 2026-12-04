import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { provideIonicAngular } from '@ionic/angular';
import { FoglioMisuraComponent } from './foglio-misura.component';
import { MeasureField } from '../../models/measurement.model';
import { quandoBreve } from '../../core/utils/date.util';
import { variazioneIt } from '../../core/utils/grafico-andamento.util';

const VITA: MeasureField = { key: 'cmVita', label: 'Vita', unit: 'cm' };
const ADDOMINALE: MeasureField = { key: 'plicaAddominale', label: 'Plica addominale', unit: 'mm', help: 'Piega verticale, 2 cm di lato all\'ombelico.' };

@Component({
  standalone: true,
  imports: [FoglioMisuraComponent],
  template: `<app-foglio-misura [aperto]="aperto()" [campo]="campo()" [ultimo]="ultimo()" [serie]="serie()" [salvando]="salvando()"
    (salva)="salvati.push($event)" (chiudi)="chiusure = chiusure + 1; aperto.set(false)"></app-foglio-misura>`
})
class Prova {
  readonly aperto = signal(false);
  readonly campo = signal<MeasureField | null>(VITA);
  readonly ultimo = signal<{ value: string; date: string } | null>(null);
  readonly serie = signal<number[]>([]);
  readonly salvando = signal(false);
  salvati: string[] = [];
  chiusure = 0;
}

/**
 * Il foglio per scrivere la misura di oggi: l'ultima volta, come e' andata dalla volta
 * prima, il campo con la sua unita', e il numero controllato prima di uscire.
 */
describe('FoglioMisuraComponent', () => {
  const foglio = () => Array.from(document.querySelectorAll<HTMLElement>('ion-modal.foglio-misura')).pop() ?? null;
  const testo = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  async function apri(prepara: (p: Prova) => void = () => {}) {
    TestBed.configureTestingModule({ providers: [provideIonicAngular({ mode: 'ios' })] });
    const fixture = TestBed.createComponent(Prova);
    const p = fixture.componentInstance;
    prepara(p);
    fixture.detectChanges();
    p.aperto.set(true);
    fixture.detectChanges();
    await vi.waitFor(() => expect(foglio()?.querySelector('.bottomsheet')).not.toBeNull());
    fixture.detectChanges();
    const q = (sel: string) => foglio()!.querySelector<HTMLElement>(sel);
    const scrivi = (valore: string) => {
      q('ion-input')!.dispatchEvent(new CustomEvent('ionInput', { bubbles: true, detail: { value: valore } }));
      fixture.detectChanges();
    };
    const salva = () => { q('ion-button.confirm')!.click(); fixture.detectChanges(); };
    return { fixture, p, q, scrivi, salva };
  }

  it('si apre con il nome della misura, e senza storia dice che e\' la prima', async () => {
    const { q } = await apri();
    expect(testo(q('.sheet-title'))).toBe('Vita');
    expect(testo(q('.foglio-ultima'))).toBe('Ancora nessuna misura');
    expect(q('.foglio-delta')).toBeNull();
    expect(q('.foglio-linea')).toBeNull();
  });

  it('con una sola misura dice l\'ultima volta e che l\'andamento viene dalla seconda', async () => {
    const { q } = await apri(p => { p.ultimo.set({ value: '99,5', date: '2020-01-05' }); p.serie.set([99.5]); });
    expect(testo(q('.foglio-ultima'))).toBe(`Ultima volta 99,5 cm · ${quandoBreve('2020-01-05')}`);
    expect(testo(q('.foglio-delta'))).toBe('Qui comparirà l\'andamento, dalla seconda misura.');
    expect(q('.foglio-linea')).toBeNull();
  });

  it('con più misure dice di quanto e\' cambiata dalla volta prima, e disegna la linea con l\'ultima misura piena', async () => {
    const { q } = await apri(p => { p.ultimo.set({ value: '99,5', date: '2020-01-05' }); p.serie.set([104, 101, 99.5]); });
    expect(testo(q('.foglio-delta'))).toBe(`${variazioneIt(-1.5)} cm dalla volta prima`);
    expect(q('.foglio-linea')).not.toBeNull();
    expect(q('.foglio-linea path')!.getAttribute('d')).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
    expect(q('.foglio-linea')!.getAttribute('aria-label')).toBe('Ultime 3 misure, da 104 a 99,5 cm');
    expect(q('.foglio-linea circle')).not.toBeNull();
  });

  it('una misura uguale alla volta prima lo dice a parole', async () => {
    const { q } = await apri(p => { p.ultimo.set({ value: '99', date: '2020-01-05' }); p.serie.set([99, 99]); });
    expect(testo(q('.foglio-delta'))).toBe('Uguale alla volta prima');
  });

  it('la linea con tutti i valori uguali sta a meta\' altezza', async () => {
    const { q } = await apri(p => { p.ultimo.set({ value: '99', date: '2020-01-05' }); p.serie.set([99, 99, 99]); });
    const ys = Array.from(q('.foglio-linea path')!.getAttribute('d')!.matchAll(/[ML][\d.]+ ([\d.]+)/g)).map(m => m[1]);
    expect(new Set(ys)).toEqual(new Set(['16.0']));
  });

  it('le pliche mostrano come si prendono; i centimetri no', async () => {
    const a = await apri(p => p.campo.set(ADDOMINALE));
    expect(testo(a.q('.foglio-aiuto'))).toBe('Piega verticale, 2 cm di lato all\'ombelico.');
    expect(testo(a.q('.unita'))).toBe('mm');
  });

  it('i centimetri non hanno il testo d\'aiuto, e il campo ha il nome e l\'unita\'', async () => {
    const { q } = await apri();
    expect(q('.foglio-aiuto')).toBeNull();
    expect(testo(q('.foglio-campo-nome'))).toBe('Oggi');
    expect(testo(q('.unita'))).toBe('cm');
    expect(q('ion-input')!.getAttribute('inputmode')).toBe('decimal');
  });

  it('salva il numero scritto con la virgola, anche se digitato col punto', async () => {
    const { p, scrivi, salva } = await apri();
    scrivi('82.5');
    salva();
    expect(p.salvati).toEqual(['82,5']);
  });

  it('salva un numero scritto con la virgola così com\'e\'', async () => {
    const { p, scrivi, salva } = await apri();
    scrivi('109,5');
    salva();
    expect(p.salvati).toEqual(['109,5']);
  });

  it('un campo vuoto non salva e dice cosa scrivere; l\'errore non c\'e\' prima del primo tentativo', async () => {
    const { p, q, salva } = await apri();
    expect(q('.foglio-errore')).toBeNull();
    salva();
    expect(p.salvati).toEqual([]);
    expect(testo(q('.foglio-errore'))).toBe('Scrivi un numero, per esempio 82,5.');
    expect(q('.foglio-errore')!.getAttribute('role')).toBe('alert');
    expect(q('ion-input')!.getAttribute('aria-invalid')).toBe('true');
    expect(q('.foglio-campo')!.classList.contains('errore')).toBe(true);
  });

  it('un numero troppo grande non salva: 250 cm, 80 mm', async () => {
    const cm = await apri();
    cm.scrivi('300');
    cm.salva();
    expect(cm.p.salvati).toEqual([]);
    expect(testo(cm.q('.foglio-errore'))).toBe('Scrivi un numero fra 1 e 250, per esempio 82,5.');
  });

  it('sulle pliche il limite e\' 80 mm e l\'esempio e\' in millimetri', async () => {
    const mm = await apri(p => p.campo.set(ADDOMINALE));
    mm.scrivi('90');
    mm.salva();
    expect(mm.p.salvati).toEqual([]);
    expect(testo(mm.q('.foglio-errore'))).toBe('Scrivi un numero fra 1 e 80, per esempio 12,5.');
  });

  it('l\'errore sparisce appena il numero e\' giusto', async () => {
    const { q, scrivi, salva } = await apri();
    salva();
    expect(q('.foglio-errore')).not.toBeNull();
    scrivi('82');
    expect(q('.foglio-errore')).toBeNull();
    expect(q('.foglio-campo')!.classList.contains('errore')).toBe(false);
  });

  it('mentre salva il tasto dice Salvo e non si preme due volte', async () => {
    const { p, fixture, q, scrivi, salva } = await apri();
    scrivi('82');
    p.salvando.set(true);
    fixture.detectChanges();
    expect(testo(q('ion-button.confirm'))).toBe('Salvo…');
    expect(q('ion-button.confirm')!.hasAttribute('disabled') || (q('ion-button.confirm') as any).disabled).toBeTruthy();
    salva();
    expect(p.salvati).toEqual([]);
  });

  it('Annulla chiude senza salvare', async () => {
    const { p, q, scrivi, fixture } = await apri();
    scrivi('82');
    q('ion-button.cancel')!.click();
    fixture.detectChanges();
    expect(p.chiusure).toBe(1);
    expect(p.salvati).toEqual([]);
  });

  it('chiuso e riaperto, il campo riparte vuoto e senza errore', async () => {
    const { p, fixture, q, scrivi, salva } = await apri();
    scrivi('300');
    salva();
    expect(q('.foglio-errore')).not.toBeNull();
    p.aperto.set(false);
    fixture.detectChanges();
    await vi.waitFor(() => expect(foglio()?.querySelector('.bottomsheet') ?? null).toBeNull());
    p.aperto.set(true);
    fixture.detectChanges();
    await vi.waitFor(() => expect(foglio()?.querySelector('.bottomsheet')).not.toBeNull());
    fixture.detectChanges();
    expect(foglio()!.querySelector('.foglio-errore')).toBeNull();
    expect(foglio()!.querySelector('ion-input')!.getAttribute('value') ?? '').toBe('');
    expect(fixture.debugElement.children[0].componentInstance.testo()).toBe('');
  });
});
