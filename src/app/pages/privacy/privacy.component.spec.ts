import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { providerPagina } from '../../../test-support/pagina';
import { PrivacyComponent } from './privacy.component';
import { AuthService } from '../../core/services/auth.service';
import { PRIVACY_VERSION } from '../../core/privacy';

/**
 * L'informativa dice cosa fa l'app. Se il testo e' diverso dal codice, non
 * informa: questi test tengono allineate le frasi che dipendono da come
 * l'app si comporta davvero (statistiche, cancellazione, titolare).
 */
describe('Informativa sulla privacy (disegno vero)', () => {
  function monta(utente: object | null) {
    TestBed.configureTestingModule({
      imports: [PrivacyComponent],
      providers: [...providerPagina(), { provide: AuthService, useValue: { currentUser: signal(utente) } }]
    });
    const fixture = TestBed.createComponent(PrivacyComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const testo = (root.textContent ?? '').replace(/\s+/g, ' ');
    return { fixture, root, testo };
  }

  it('porta la versione, che finisce sul profilo di chi accetta', () => {
    const { testo } = monta(null);
    expect(testo).toContain(`Versione ${PRIVACY_VERSION}`);
  });

  it('le statistiche d\'uso sono facoltative e si basano sul consenso, ritirabile da Impostazioni', () => {
    const { testo } = monta(null);
    expect(testo).toContain('Statistiche d\'uso, solo se le accendi tu');
    expect(testo).toContain('art. 6.1.a GDPR');
    expect(testo).toContain('Impostazioni › Privacy');
    // Il vecchio testo le dava per sempre attive.
    expect(testo).not.toContain('Statistiche d\'uso anonime, raccolte');
  });

  it('eliminare l\'account toglie anche l\'accesso: non resta nulla da chiedere al titolare', () => {
    const { testo } = monta(null);
    expect(testo).toContain('Elimina account');
    expect(testo).toContain('anche l\'accesso');
    expect(testo).not.toContain('restano finché non vengono rimosse dal titolare');
    expect(testo).not.toContain('Chiudere l\'account');
  });

  it('chi non e\' entrato torna all\'accesso', () => {
    const { root } = monta(null);
    const link = root.querySelector<HTMLElement>('a.torna')!;
    expect(link.textContent).toContain('Torna all\'accesso');
    expect(root.querySelector('button.torna')).toBeNull();
  });

  it('chi e\' dentro l\'app vede "Indietro", non "Torna all\'accesso"', () => {
    const { root } = monta({ uid: 'u1' });
    expect(root.querySelector('a.torna')).toBeNull();
    expect(root.querySelector<HTMLButtonElement>('button.torna')!.textContent).toContain('Indietro');
  });

  /** La cronologia di jsdom ha una voce sola: per provare i due casi si fissa la lunghezza. */
  function tocca(lunghezza: number) {
    const { root } = monta({ uid: 'u1' });
    const indietro = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => {});
    const vai = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const lunga = vi.spyOn(window.history, 'length', 'get').mockReturnValue(lunghezza);
    root.querySelector<HTMLButtonElement>('button.torna')!.click();
    lunga.mockRestore();
    return { indietro, vai };
  }

  it('"Indietro" torna alla pagina da cui si e\' venuti', () => {
    const { indietro, vai } = tocca(3);
    expect(indietro).toHaveBeenCalledTimes(1);
    expect(vai).not.toHaveBeenCalled();
  });

  it('se la pagina e\' stata aperta a mano e non c\'e\' un prima, ripiega sull\'Account', () => {
    const { indietro, vai } = tocca(1);
    expect(vai).toHaveBeenCalledWith('/account');
    expect(indietro).not.toHaveBeenCalled();
  });
});
