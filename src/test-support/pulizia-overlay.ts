import { afterEach } from 'vitest';

/**
 * Dopo ogni test, via gli overlay di Ionic rimasti nel documento.
 *
 * Un `ion-modal` (il foglio dei pesi, quello del recupero, le conferme) non
 * resta dentro il componente: quando si apre Ionic lo attacca al body, e
 * l'albero del test che lo ha creato lo distrugge senza portarselo via. Il
 * test dopo parte allora con un overlay "aperto" dimenticato - e con due
 * overlay aperti il fuoco rimbalza: la trappola del fuoco di Ionic rimette il
 * fuoco in quello piu' recente, il gestore del suo foglio lo riporta sulla
 * maniglia, e cosi' via finche' lo stack non finisce ("Maximum call stack size
 * exceeded", a volte appena un avviso, a volte un errore che fa uscire la
 * suite con 1). Dipende dai tempi, quindi veniva fuori una volta ogni tanto, in
 * un file che non c'entrava.
 *
 * E' registrato in angular.json (setupFiles): vale per ogni file di test.
 */
const OVERLAY = 'ion-modal, ion-popover, ion-alert, ion-action-sheet, ion-loading, ion-toast, ion-picker-legacy';

afterEach(() => {
  document.querySelectorAll(OVERLAY).forEach(el => el.remove());
});
