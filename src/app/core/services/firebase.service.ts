import { Injectable, signal } from '@angular/core';
import { initializeApp, FirebaseApp } from 'firebase/app';
import { initializeFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getAuth, Auth, connectAuthEmulator } from 'firebase/auth';
import { Analytics, getAnalytics, isSupported, setAnalyticsCollectionEnabled } from 'firebase/analytics';
import { deleteInstallations, getInstallations } from 'firebase/installations';
import { environment } from '../../../environments/environment';
import {
  salvaConsensoStatistiche, statisticheConsentite, togliCookieStatistiche
} from '../utils/statistiche.util';

/**
 * Inizializza l'app Firebase  ed espone
 * le istanze di Firestore e Auth usate in tutta l'app.
 *
 * Analytics parte SOLO se chi usa l'app l'ha acceso (Impostazioni > Privacy),
 * e solo se il browser lo supporta. Finche' non e' acceso non si carica lo
 * script di Google, non si crea nessun identificativo e non si scrive nessun
 * cookie: avviarlo in automatico, come si faceva, e' un trattamento senza
 * consenso (vedi statistiche.util).
 */
@Injectable({ providedIn: 'root' })
export class FirebaseService {
  readonly app: FirebaseApp;
  readonly db: Firestore;
  readonly auth: Auth;
  analytics: Analytics | null = null;
  /** Le statistiche d'uso sono accese su questo dispositivo. E' un signal perche' la pagina Impostazioni lo mostra. */
  readonly statistiche = signal(statisticheConsentite());

  private useEmulators(): boolean {
    try { return localStorage.getItem('useEmulators') === '1'; } catch { return false; }
  }

  constructor() {
    this.app = initializeApp(environment.firebase);
    // Safari (in particolare con iCloud Private Relay, content blocker o certe reti
    // mobili/aziendali) puo' bloccare in modo silenzioso lo stream WebChannel di
    // Firestore usato di default: la richiesta resta sospesa a tempo indeterminato
    // senza mai risolversi ne' rigettarsi. Forziamo il long-polling (auto-rilevato)
    // per usare normali richieste HTTP invece dello streaming, compatibili ovunque.
    this.db = initializeFirestore(this.app, {
      experimentalAutoDetectLongPolling: true
    });
    this.auth = getAuth(this.app);

    // Solo in sviluppo e solo su richiesta (localStorage.useEmulators = '1'): prova l'app
    // sugli emulatori locali di firebase.json invece che su un progetto vero.
    if (!environment.production && this.useEmulators()) {
      connectAuthEmulator(this.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(this.db, '127.0.0.1', 8080);
    }

    if (this.statistiche()) void this.avviaStatistiche();
  }

  /**
   * Accende o spegne le statistiche d'uso. Accese: parte Analytics subito.
   * Spente: si ferma la raccolta, si tolgono i cookie e l'identificativo che
   * Firebase aveva dato a questo browser; lo script gia' caricato resta in
   * memoria fino alla prossima apertura, ma non manda piu' niente e al
   * prossimo avvio non viene nemmeno scaricato.
   */
  async impostaStatistiche(acceso: boolean): Promise<void> {
    salvaConsensoStatistiche(acceso);
    this.statistiche.set(acceso);
    if (acceso) {
      await this.avviaStatistiche();
      return;
    }
    if (this.analytics) {
      try { setAnalyticsCollectionEnabled(this.analytics, false); } catch { /* niente da fermare */ }
    }
    togliCookieStatistiche(document, location.hostname);
    try { await deleteInstallations(getInstallations(this.app)); } catch { /* l'identificativo non c'era o la rete manca */ }
  }

  private async avviaStatistiche(): Promise<void> {
    try {
      if (!(await isSupported())) return;
      // Nel frattempo si puo' essere cambiato idea.
      if (!this.statistiche()) return;
      this.analytics = getAnalytics(this.app);
      setAnalyticsCollectionEnabled(this.analytics, true);
    } catch {
      /* analytics non disponibile in questo contesto */
    }
  }
}
