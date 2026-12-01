import { describe, expect, it } from 'vitest';

/**
 * La pulizia degli overlay dopo ogni test (vedi pulizia-overlay.ts) e'
 * registrata in angular.json: se qualcuno la toglie di la', il secondo test
 * trova l'overlay lasciato dal primo e fallisce. I due test vanno in ordine.
 */
describe('pulizia degli overlay fra un test e l\'altro', () => {
  it('un overlay lasciato nel documento da un test...', () => {
    for (const tag of ['ion-modal', 'ion-popover', 'ion-alert', 'ion-action-sheet', 'ion-loading', 'ion-toast']) {
      document.body.appendChild(document.createElement(tag));
    }
    expect(document.querySelectorAll('ion-modal, ion-popover, ion-alert, ion-action-sheet, ion-loading, ion-toast').length).toBe(6);
  });

  it('...non arriva al test dopo', () => {
    expect(document.querySelectorAll('ion-modal, ion-popover, ion-alert, ion-action-sheet, ion-loading, ion-toast').length).toBe(0);
  });

  it('il resto del documento resta com\'era', () => {
    const resto = document.createElement('div');
    resto.id = 'non-un-overlay';
    document.body.appendChild(resto);
    expect(document.getElementById('non-un-overlay')).not.toBeNull();
    resto.remove();
  });
});
