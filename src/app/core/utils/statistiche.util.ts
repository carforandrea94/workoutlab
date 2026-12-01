/**
 * Il consenso alle statistiche d'uso (Google Analytics per Firebase).
 *
 * Stanno spente finche' chi usa l'app non le accende, e si sceglie per
 * dispositivo: e' li' che Analytics mette il suo identificativo e i suoi
 * cookie, quindi e' li' che il consenso va dato e ritirato. Un'impostazione
 * sull'account non basterebbe: il telefono e il portatile sono due browser.
 *
 * Il valore sta in localStorage e non su Firestore perche' dev'essere letto
 * PRIMA di avviare qualsiasi cosa di Google - anche prima che l'account sia
 * pronto - e perche' uscire dall'account non lo cancella: chi ha detto no
 * resta un no.
 */
export const STATISTICHE_KEY = 'statisticheDUso';

/** Vero solo se qualcuno ha acceso le statistiche su questo dispositivo. */
export function statisticheConsentite(): boolean {
  try { return localStorage.getItem(STATISTICHE_KEY) === '1'; } catch { return false; }
}

export function salvaConsensoStatistiche(acceso: boolean): void {
  try {
    if (acceso) localStorage.setItem(STATISTICHE_KEY, '1');
    else localStorage.removeItem(STATISTICHE_KEY);
  } catch { /* senza archivio non si ricorda: al prossimo avvio restano spente, che e' il lato giusto */ }
}

/** Il cookie e' di Google Analytics: _ga, _ga_<id>, _gid, _gat. */
const COOKIE_ANALYTICS = /^_g(a|id|at)(_|$)/;

/**
 * Toglie i cookie di Analytics quando si ritira il consenso. Il dominio con
 * cui sono stati scritti dipende dal sito (e dal suffisso pubblico), quindi
 * si prova con tutti i possibili: con quello sbagliato il browser non
 * cancella niente.
 */
export function togliCookieStatistiche(doc: { cookie: string }, host: string): void {
  const nomi = doc.cookie.split(';').map(c => c.split('=')[0].trim()).filter(n => COOKIE_ANALYTICS.test(n));
  if (!nomi.length) return;
  const pezzi = host.split('.');
  const domini = ['', ...pezzi.map((_, i) => pezzi.slice(i).join('.')).filter(d => d.includes('.') || pezzi.length === 1)];
  for (const nome of nomi) {
    for (const d of domini) {
      doc.cookie = `${nome}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
    }
  }
}
