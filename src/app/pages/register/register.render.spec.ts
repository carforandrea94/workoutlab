import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { NavController } from '@ionic/angular';
import { describe, expect, it, vi } from 'vitest';
import { providerPagina } from '../../../test-support/pagina';
import { AuthService } from '../../core/services/auth.service';
import { RegisterComponent } from './register.component';

/**
 * L'accettazione dell'informativa e' la base giuridica di tutto il trattamento:
 * la casella deve essere un controllo solo, annunciabile da un lettore di
 * schermo, e l'informativa un collegamento a parte.
 */
describe('RegisterComponent — l\'accettazione dell\'informativa (disegno vero)', () => {
  function monta() {
    TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        ...providerPagina(),
        { provide: NavController, useValue: { navigateRoot: vi.fn(async () => true) } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
        { provide: AuthService, useValue: { hasPendingProfile: () => false } }
      ]
    });
    const fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('la casella parte spenta e non contiene altri controlli: niente link dentro il suo testo', () => {
    const { root } = monta();
    const casella = root.querySelector<HTMLElement & { checked?: boolean }>('ion-checkbox#reg-privacy')!;
    expect(casella).toBeTruthy();
    expect(casella.checked ?? false).toBe(false);
    expect(casella.querySelector('a, button, input, ion-button')).toBeNull();
    expect((casella.textContent ?? '').replace(/\s+/g, ' ').trim()).toBe('Ho letto e accetto l\'informativa sulla privacy.');
  });

  it('l\'informativa e\' un collegamento a parte, in una scheda nuova, che la casella richiama', () => {
    const { root } = monta();
    const link = root.querySelector<HTMLAnchorElement>('a#reg-privacy-link')!;
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/privacy');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(root.querySelector('ion-checkbox#reg-privacy')!.getAttribute('aria-describedby')).toContain('reg-privacy-link');
    // Fuori dalla casella.
    expect(link.closest('ion-checkbox')).toBeNull();
  });
});
