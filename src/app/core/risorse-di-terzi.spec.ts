import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Ogni risorsa presa da un servizio esterno (un font, uno script) manda al suo
 * titolare l'indirizzo IP di chi apre l'app, prima di qualunque consenso. Il
 * Tribunale di Monaco ha condannato un sito per i Google Fonts caricati cosi',
 * e il Garante italiano ha detto lo stesso di Analytics senza consenso. Questi
 * test tengono fuori la strada piu' facile per rimetterli: un <link> copiato da
 * una guida, una chiamata a getAnalytics all'avvio.
 */
describe('l\'app non chiama servizi di terzi prima del consenso', () => {
  let fs: any;
  beforeAll(async () => {
    const nome = 'node:fs';
    fs = await import(/* @vite-ignore */ nome);
  });
  const testo = (p: string) => fs.readFileSync(p, 'utf8') as string;

  it('index.html e gli stili non caricano font, script o fogli da host esterni', () => {
    const fonti = { 'src/index.html': testo('src/index.html'), 'src/styles.css': testo('src/styles.css') };
    const vietati = [
      'fonts.googleapis.com', 'fonts.gstatic.com', 'googletagmanager.com', 'google-analytics.com',
      'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com', 'use.typekit.net', 'use.fontawesome.com'
    ];
    for (const [nome, contenuto] of Object.entries(fonti)) {
      // I commenti possono nominarli: quello che conta e' il codice che li chiama.
      const senzaCommenti = contenuto.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const host of vietati) expect(senzaCommenti, `${nome} → ${host}`).not.toContain(host);
    }
  });

  it('Inter sta nel progetto: ogni file del @font-face esiste ed e\' woff2', () => {
    const css = testo('src/styles.css');
    const blocchi = css.match(/@font-face\s*\{[^}]*font-family:\s*'Inter'[^}]*\}/g) ?? [];
    expect(blocchi.length).toBeGreaterThanOrEqual(2);
    for (const b of blocchi) {
      const url = b.match(/url\((fonts\/[^)]+\.woff2)\)/);
      expect(url, b).toBeTruthy();
      expect(fs.existsSync(`src/${url![1]}`), url![1]).toBe(true);
    }
    // La licenza (OFL) viaggia con i file.
    expect(fs.existsSync('src/fonts/Inter-LICENSE-OFL.txt')).toBe(true);
  });

  it('Analytics si avvia solo da FirebaseService, e solo dopo aver controllato il consenso', () => {
    const elenco = (fs.readdirSync('src', { recursive: true }) as string[])
      .filter(f => f.endsWith('.ts') && !f.endsWith('.spec.ts'));
    const chiamanti = elenco.filter(f => /\bgetAnalytics\s*\(/.test(testo(`src/${f}`)));
    expect(chiamanti).toEqual(['app/core/services/firebase.service.ts']);

    const servizio = testo('src/app/core/services/firebase.service.ts');
    // Nel costruttore non c'e' una chiamata diretta: passa dal consenso.
    const costruttore = servizio.slice(servizio.indexOf('constructor()'), servizio.indexOf('async impostaStatistiche'));
    expect(costruttore).not.toMatch(/getAnalytics\s*\(/);
    expect(costruttore).toMatch(/if \(this\.statistiche\(\)\) void this\.avviaStatistiche\(\)/);
    expect(servizio).toContain('readonly statistiche = signal(statisticheConsentite())');
  });
});
