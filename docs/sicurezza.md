# Sicurezza, privacy e traffico anomalo: cosa c'è e cosa resta da fare

Questo documento nasce da un controllo dell'app prima del lancio (privacy,
accessibilità, traffico insolito, chiamate ricorsive ai servizi Google). Dice
**cosa è già nel codice**, **cosa dipende da te** (si fa dalla console o col
titolare, non dal codice) e **cosa è stato escluso apposta**.

## 1. Privacy (GDPR)

### Già nel codice

| Cosa | Dove |
|---|---|
| Informativa dentro l'app, versionata; si legge dall'accesso, dall'iscrizione e da Impostazioni › Privacy | `src/app/pages/privacy/`, `src/app/core/privacy.ts` |
| Accettazione + versione sul profilo, pretese anche dalle regole di Firestore | `firestore.rules` (`allow create`) |
| Ognuno vede e scrive solo i propri dati | `firestore.rules` |
| Cancellazione dell'account: svuota le raccolte a lotti, poi il profilo, poi l'utente su Authentication | `AuthService.deleteAccount` |
| Database in UE (`eur3`) | `firebase.json` |
| **Font dal proprio dominio.** Prima Inter si scaricava da `fonts.googleapis.com`: ogni apertura mandava a Google l'IP del telefono, senza consenso e senza dirlo | `src/fonts/`, `src/styles.css` |
| **Statistiche d'uso solo con consenso.** Google Analytics partiva da solo a ogni avvio; ora sta spento finché chi usa l'app non lo accende (Impostazioni › Privacy). Spegnendolo si fermano la raccolta, i cookie `_ga*` e l'identificativo del dispositivo | `FirebaseService`, `statistiche.util.ts` |
| Test che impediscono di rimettere font o script di terzi, o di far partire Analytics senza consenso | `src/app/core/risorse-di-terzi.spec.ts` |

### Da fare tu (non si può dal codice)

1. **Compilare i campi evidenziati nell'informativa**: titolare, indirizzo,
   partita IVA/codice fiscale, email di contatto. Oggi nell'app compaiono come
   `[NOME O RAGIONE SOCIALE DEL TITOLARE]` ecc. Senza, l'informativa non è
   valida. Sono in `src/app/pages/privacy/privacy.component.html`; ricordati
   di cambiare `PRIVACY_VERSION` in `src/app/core/privacy.ts` se il testo
   cambia in modo sostanziale.
2. **Google Analytics (console Firebase › Analytics › Impostazioni dati)**:
   accettare i termini di trattamento dei dati, disattivare Google Signals e
   le "informazioni dettagliate sulla pubblicità", e portare la conservazione
   dei dati a 2 mesi (il minimo).
3. **Registro dei trattamenti** (art. 30 GDPR): un foglio con categorie di dati
   (peso, pliche, età, sesso: dati sulla salute, art. 9), scopo, base
   giuridica, responsabile (Google Ireland), tempi di conservazione. Con dati
   sulla salute conviene valutare anche una **DPIA** (art. 35) con un
   consulente.
4. **Chi ha già un account** ha accettato la versione `2026-10-26.1`. L'app non
   chiede di riaccettare quando il testo cambia (lo dice anche il commento in
   `privacy.component.ts`). Con la modifica di oggi (Analytics diventa
   facoltativo) il testo è più favorevole a chi lo usa, quindi non serve; per
   una modifica in senso contrario sì.

### Escluso apposta

* **Il consenso alle statistiche non è registrato sul server**: sta sul
  dispositivo (`localStorage`), come un cookie. Va bene perché serve solo a
  decidere se far partire Analytics; se un giorno servisse *dimostrare* il
  consenso (art. 7.1) si può aggiungere un campo al profilo, ma richiede una
  modifica alle regole di Firestore.

## 2. Accessibilità (AgID / Legge Stanca / WCAG)

Gli obblighi di AgID (dichiarazione di accessibilità, linee guida di design)
valgono per la pubblica amministrazione e per i privati con fatturato oltre 500
milioni di euro. Per un'app di allenamento di un privato **non sono
obbligatori**; l'European Accessibility Act, in vigore dal 28 giugno 2025,
riguarda e-commerce, servizi bancari e poco altro, e esclude le microimprese.
Il riferimento tecnico, se lo si vuole rispettare, è WCAG 2.1 livello AA.
Il controllo fatto è in fondo a questo file.

## 3. Traffico insolito e attacchi DoS

### Cosa c'è già

* **Hosting**: dietro la rete di Google, che assorbe gli attacchi
  volumetrici. I file `*.js` e `*.css` hanno nome con hash e cache immutabile,
  quindi un picco di visite pesa poco.
* **Cloud Functions**: una sola funzione (`promemoria`), pianificata, **senza
  indirizzo pubblico**: non si può chiamare da fuori. `maxInstances: 1`,
  timeout 120 s, al massimo 500 documenti per giro, nessun riprovo automatico.
  Non ci sono funzioni che scattano su Firestore, quindi una scrittura non può
  far partire una funzione che a sua volta scrive (il giro infinito classico).
* **Intestazioni di sicurezza** su ogni risposta (`firebase.json`):
  `nosniff`, referrer ridotto, nessun permesso di camera, microfono o
  posizione.
* **Letture condivise**: entrare in Progressi leggeva due volte tutte le
  sedute e due volte tutte le misure (ogni documento letto si paga e conta
  nella quota gratuita). Ora le richieste simultanee condividono una lettura
  (`LetturaCondivisa`).
* **Cancellazione dell'account a lotti** da 400 documenti, non una richiesta
  per documento tutte insieme.
* Salvataggi delle bozze con attesa di mezzo secondo; nessun `onSnapshot` né
  intervalli che chiamano servizi Google (i `setInterval` dell'app sono
  cronometri locali).

### Da fare tu, dalla console

1. **Avviso di budget e tetto di spesa** (Google Cloud › Fatturazione › Budget
   e avvisi): per esempio 1 € con avvisi al 50%, 90% e 100%. Con il piano
   Blaze (necessario per i promemoria) è la protezione che conta davvero: un
   attacco, o un errore, si vede dopo ore, non dopo il conto. Per un tetto
   vero si collega al budget una funzione che scollega la fatturazione (guida
   "Disable billing with notifications" di Google Cloud).
2. **App Check** (console Firebase › App Check): fa rifiutare a Firestore e
   Authentication le richieste che non vengono dall'app vera (script, curl,
   altri siti con la tua chiave). È la difesa principale contro l'abuso della
   chiave Firebase, che per forza sta nel codice pubblico. Si registra l'app
   web con reCAPTCHA Enterprise (o v3), si **osserva per qualche giorno** nella
   console quante richieste sarebbero rifiutate, e solo poi si attiva
   l'applicazione. Nel codice serve poi `initializeAppCheck` con la chiave del
   sito: non è stato aggiunto perché senza la chiave non farebbe niente e
   reCAPTCHA è un altro servizio di Google da dichiarare nell'informativa.
3. **Limitare la chiave API del browser** (Google Cloud › API e servizi ›
   Credenziali › chiave "Browser key"): restrizione per referrer a
   `https://workout-lab-8c567.web.app/*` e
   `https://workout-lab-8c567.firebaseapp.com/*`, e solo le API che servono
   (Identity Toolkit, Token Service, Firestore, Firebase Installations, e
   Firebase Cloud Messaging/Analytics se servono).
4. **Authentication** (console Firebase › Authentication › Impostazioni):
   attivare la *protezione dall'enumerazione delle email* e verificare i
   criteri sulla password.
5. **Quote Firestore** (Google Cloud › Quote): abbassare i limiti di letture e
   scritture al giorno a un valore ragionevole per i tuoi utenti.

### Escluso apposta

* **`Cross-Origin-Opener-Policy`**: spezza il popup dell'accesso con Google.
* **`X-Frame-Options` e `Content-Security-Policy`**: la pagina di accesso di
  Firebase (`/__/auth/iframe`) è incorporata dall'app da un altro dominio, e un
  divieto globale potrebbe bloccarla; una CSP scritta senza poterla provare
  sull'app vera rischia di spegnere stili inline di Ionic o gli script di
  Firebase. Vanno aggiunte provandole su un canale di anteprima
  (`firebase hosting:channel:deploy`), non direttamente in produzione.
* **Limiti di frequenza dentro Firestore**: le regole non possono contare le
  richieste per utente. Lo fa App Check, o un controllo sul server.

## 4. Controllo di accessibilità (axe-core 4.10, WCAG 2.1 A/AA + buone pratiche)

Fatto sulla build di produzione, a 390 px, in tema chiaro e scuro, sulle sole
pagine che si aprono senza account: accesso, iscrizione, informativa. Le
pagine dentro l'app non sono state provate con axe (servono un account e
Firebase); per quelle si è fatta solo una scansione dei modelli (nessun
pulsante senza nome accessibile, nessuna immagine senza `alt`, `lang="it"`).

Corretti:

| Problema | Dove | Come |
|---|---|---|
| Controllo dentro un controllo (`nested-interactive`, grave): il collegamento all'informativa stava dentro la casella di accettazione | Iscrizione | Il collegamento è fuori dalla casella, sotto, e la casella lo richiama con `aria-describedby` |
| Contrasto insufficiente (4,09:1 invece di 4,5:1) nei campi da compilare dell'informativa | Informativa, tema chiaro | Testo in colore pieno su fondo ambra |

**Non corretti, da decidere:**

* `meta-viewport` (critico, su ogni pagina): `index.html` ha
  `maximum-scale=1.0`, che su Android/Chrome impedisce di ingrandire con le
  dita. Su iPhone, che è la piattaforma dell'app, Safari ignora quel valore dal
  2016 e lo zoom funziona comunque. Non è stato tolto perché alcuni campi
  numerici (peso, ripetizioni, quantità) hanno testo da 13–14,5 px: sotto i 16
  px iOS ingrandisce da solo la pagina quando si tocca il campo, ed è proprio
  `maximum-scale` a evitarlo. Per toglierlo serve prima portare quei campi a 16
  px, che cambia l'aspetto.
* `aria-required-parent` (critico, solo Accesso): le due voci "Accedi / Crea un
  account" sono un `ion-segment`. Ionic dà ai suoi pulsanti interni `role="tab"`
  e dall'esterno non si può cambiare; il gruppo dichiara `role="group"` per
  scelta (le frecce non spostano la selezione, e un `tablist` lo prometterebbe).
  Lo risolverebbe sostituire il segmento con due pulsanti `aria-pressed`.
