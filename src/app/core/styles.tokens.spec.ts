import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Le soglie di leggibilita' stanno nei token: se qualcuno le riabbassa, tutto cio'
 * che li usa (una cinquantina di ruoli: etichette, note, "rip.", tab) torna sotto
 * i 12 px che il rilevatore e la lettura "a un metro" non perdonano.
 */
describe('styles.css — soglie di leggibilita\'', () => {
  let css = '';
  // I test girano in Node ma il progetto non ha i tipi di Node: il modulo si carica per nome.
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const px = (token: string) => {
    const m = css.match(new RegExp(`--${token}:\\s*([0-9.]+)px`));
    if (!m) throw new Error(`token --${token} non trovato`);
    return parseFloat(m[1]);
  };

  it('il testo piu\' piccolo non scende sotto gli 11 px', () => {
    expect(px('text-2xs')).toBeGreaterThanOrEqual(11);
  });

  it('metadati e note non scendono sotto i 12 px', () => {
    expect(px('text-xs')).toBeGreaterThanOrEqual(12);
  });

  it('la scala resta ordinata: ogni gradino e\' piu\' grande del precedente', () => {
    const scala = ['text-2xs', 'text-xs', 'text-sm', 'text-md', 'text-lg'].map(px);
    for (let i = 1; i < scala.length; i++) expect(scala[i]).toBeGreaterThan(scala[i - 1]);
  });

  it('nessun corpo di testo fisso sotto gli 11 px nel foglio di stile', () => {
    const fissi = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].map(m => parseFloat(m[1]));
    expect(fissi.filter(n => n < 11)).toEqual([]);
  });

  it('le tacche vicine della ruota non si sbiadiscono sotto la soglia di contrasto', () => {
    // A opacita' .45 il testo vicino al valore scelto aveva 1,8:1 in chiaro e 3:1 in scuro.
    const regola = css.match(/\.wheel-item\{[^}]*\}/)?.[0] ?? '';
    expect(regola).not.toMatch(/opacity\s*:\s*0?\.[0-9]+/);
  });
});

/**
 * Barra, fascia del recupero e pillola sono fisse sopra il contenuto: per il
 * browser quello che sta sotto e' gia' "in vista", e il Tab non lo scorreva mai
 * piu' su (7 tappe su 49 in sessione finivano dietro la fascia). Il margine di
 * scorrimento dice quanto del fondo e' coperto.
 */
describe('styles.css — il Tab porta in vista quello che sta sotto la barra', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });

  it('il contenuto che scorre ha un margine di scorrimento in basso, fatto di quanto e\' coperto', () => {
    const regola = css.match(/ion-content::part\(scroll\)\{[^}]*\}/)?.[0] ?? '';
    expect(regola).toMatch(/scroll-padding-bottom:\s*calc\(var\(--coperto-base\)\s*\+\s*var\(--coperto-pillola\)/);
  });

  it('con la fascia del recupero il coperto e\' la sua altezza', () => {
    expect(css).toMatch(/:root\.con-fascia\{--coperto-base:calc\(var\(--restbar-h\)\s*\+\s*var\(--tabbar-gap\)\)/);
  });

  it('senza barra il coperto e\' solo l\'area sicura, e la pillola ne aggiunge', () => {
    expect(css).toMatch(/:root\.senza-tabbar\{--coperto-base:var\(--safe-b\)/);
    expect(css).toMatch(/:root\.con-pillola\{--coperto-pillola:\s*[0-9]+px/);
  });

  it('il campo "Aggiungi alimento" mostra il focus', () => {
    // Era l'unico campo dell'app senza segno di focus (ion-input non ha outline proprio).
    expect(css).toMatch(/\.shop-addrow ion-input:focus-within\{[^}]*border-color:var\(--accent\)/);
  });
});

/**
 * ion-tab-bar e' content-box: --tabbar-h misura lo spazio dei tasti, e
 * imbottitura e bordo si sommano (52 + 12 + 2 = 66). La pillola della sessione
 * contava 60 e finiva 4 px dentro la barra: tutto cio' che si appoggia sopra la
 * barra, o le lascia posto, deve partire dall'altezza che occupa davvero.
 */
describe('styles.css — la barra in basso si misura per quanto occupa davvero', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const px = (token: string) => parseFloat(css.match(new RegExp(`--${token}:\\s*([0-9.]+)px`))![1]);

  it('l\'altezza vera e\' quella dei tasti piu\' imbottitura e bordo', () => {
    expect(css).toMatch(/--tabbar-outer:\s*calc\(var\(--tabbar-h\)\s*\+\s*var\(--tabbar-pad\)\s*\*\s*2\s*\+\s*2px\)/);
    // Il bordo e' di 1 px per lato: se cambia, il "+ 2px" va con lui.
    expect(css).toMatch(/\.tabbar\{[^}]*border:\s*1px solid/);
  });

  it('la barra e\' davvero content-box, o il token non serve', () => {
    // Se qualcuno le da border-box, --tabbar-outer sovrastima e la pillola si stacca.
    expect(css).not.toMatch(/\.tabbar\{[^}]*box-sizing:\s*border-box/);
  });

  it('la pillola della sessione sta sopra la barra, non dentro', () => {
    expect(css).toMatch(/\.sessionpill\{[^}]*transform:translateY\(calc\(-1 \* \(var\(--tabbar-outer\) \+ 10px\)\)\)/);
  });

  it('nessuno spazio sopra la barra si calcola ancora con la sola altezza dei tasti', () => {
    const senzaCommenti = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const regole = senzaCommenti.match(/[^{}]*\{[^}]*--tabbar-h[^}]*\}/g) ?? [];
    // L'unico posto dove --tabbar-h puo' restare e' la barra stessa (height), la sua
    // definizione e il tasto della barra in basso dell'allenamento, alto quanto i suoi.
    const intrusi = regole.filter(r => !/^\s*\.tabbar\{/.test(r) && !/--tabbar-outer:|--tabbar-h:\s*\d+px/.test(r)
      && !/^\s*ion-footer\.barra-azione ion-button\.setdone\{min-height:var\(--tabbar-h\);\}$/.test(r));
    expect(intrusi).toEqual([]);
  });

  it('la fascia del recupero resta la piu\' alta, ma di poco: prende il posto della barra', () => {
    expect(px('restbar-h')).toBeGreaterThanOrEqual(px('tabbar-h') + 2 * px('tabbar-pad') + 2);
  });
});

/**
 * Sopra i tasti in basso ("Inizia allenamento", "Fatta", "Ho mangiato questo")
 * c'era una sfumatura nera che copriva il fondo dell'ultima card: il contenuto
 * finisce netto dove comincia il footer. E nell'allenamento le card sono alte
 * quanto il loro contenuto, come nella Dieta.
 */
describe('styles.css — il fondo della pagina e le card dello slider', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  });

  it('niente sfumatura sopra i tasti in basso', () => {
    expect(css).not.toMatch(/\.(avvio|salva)::before/);
  });

  it('le card dello slider non si allungano tutte sulla piu\' alta', () => {
    expect(css).toMatch(/\.exslider\{[^}]*align-items:flex-start/);
  });
});

/**
 * Il vetro delle barre che galleggiano sopra la pagina (barra delle tab,
 * fascia del recupero, pillola della sessione). Le card restano piene: il
 * vetro dietro un testo fa dipendere il contrasto da cosa ci scorre sotto, ed
 * e' per questo che una volta era stato tolto. Qui si tiene il conto: con
 * l'accento pieno che passa sotto la barra (il caso peggiore realistico), le
 * scritte piccole delle barre restano sopra 4,5:1.
 */
describe('styles.css — il vetro delle barre', () => {
  let css = '';
  let scuro = '';
  let chiaro = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    scuro = css.match(/:root\s*\{([\s\S]*?)\n\}/)![1];
    chiaro = css.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n\}/)![1];
  });

  type Rgba = [number, number, number, number];
  // Come il browser: un token che il tema chiaro non ridefinisce viene dal
  // :root, e un var() si legge coi valori del tema in cui si usa.
  const colore = (blocco: string, token: string): Rgba => {
    const v = (blocco.match(new RegExp(`--${token}:\\s*([^;]+);`)) ?? scuro.match(new RegExp(`--${token}:\\s*([^;]+);`)))?.[1].trim();
    if (!v) throw new Error(`--${token} non trovato`);
    const rif = v.match(/^var\(--([\w-]+)\)$/);
    if (rif) return colore(blocco, rif[1]);
    const hex = v.match(/^#([0-9a-f]{6})$/i);
    if (hex) return [0, 2, 4].map(i => parseInt(hex[1].slice(i, i + 2), 16) / 255).concat(1) as Rgba;
    const rgba = v.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)$/);
    if (!rgba) throw new Error(`--${token}: "${v}" non e' un colore pieno o rgba`);
    return [+rgba[1] / 255, +rgba[2] / 255, +rgba[3] / 255, +rgba[4]];
  };
  const sopra = (c: Rgba, fondo: Rgba): Rgba => [0, 1, 2].map(i => c[3] * c[i] + (1 - c[3]) * fondo[i]).concat(1) as Rgba;
  const luce = (c: Rgba) => {
    const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const rapporto = (a: Rgba, b: Rgba) => {
    const [x, y] = [luce(a), luce(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  for (const [tema, blocco] of [['scuro', () => scuro], ['chiaro', () => chiaro]] as const) {
    it(`tema ${tema}: con l'accento sotto, etichette e accento sul vetro restano sopra 4,5:1`, () => {
      const accento = colore(blocco(), 'brand');
      const vetro = sopra(colore(blocco(), 'glass-bg'), accento);
      expect(colore(blocco(), 'glass-bg')[3]).toBeLessThan(1);   // e' davvero vetro
      expect(rapporto(sopra(colore(blocco(), 'label-3'), vetro), vetro)).toBeGreaterThanOrEqual(4.5);
      expect(rapporto(accento, vetro)).toBeGreaterThanOrEqual(4.5);
      // "Recupero finito" sulla barra di "Fatta": la scritta nel colore del
      // testo, il verde solo alla spunta, che come icona vuole 3:1.
      expect(rapporto(colore(blocco(), 'label'), vetro)).toBeGreaterThanOrEqual(4.5);
      expect(rapporto(colore(blocco(), 'state-success'), vetro)).toBeGreaterThanOrEqual(3);
      // Gli avvisi d'errore, sulla stessa pillola: la x rossa e' un'icona, 3:1.
      // Il rosso dei testi, non quello dei fondi (in scuro e' un bordeaux).
      expect(rapporto(colore(blocco(), 'state-danger-text'), vetro)).toBeGreaterThanOrEqual(3);
    });
  }

  it('la sfocatura sta solo sulle barre che galleggiano, non sulle card', () => {
    const regole = css.match(/[^{}]*\{[^{}]*backdrop-filter[^{}]*\}/g) ?? [];
    const selettori = regole.map(r => r.slice(0, r.indexOf('{')).trim());
    expect(selettori.sort()).toEqual([
      // "Recupero finito" e gli avvisi dell'app: la stessa pillola.
      '.restbar', '.sessionpill', '.tabbar', 'ion-footer.barra-azione .fine-recupero,.apptoast',
      // "Segna come da fare" della Dieta: il tasto della barra in basso, a pasto fatto.
      'ion-footer.barra-azione ion-button.setdone.salva-btn.fatto'
    ]);
  });

  it('senza backdrop-filter, o con "riduci trasparenza" e "aumenta contrasto", le barre tornano piene', () => {
    expect(css).toMatch(/@supports not \(\(backdrop-filter:blur\(1px\)\) or \(-webkit-backdrop-filter:blur\(1px\)\)\)\{\s*:root,:root\[data-theme="light"\]\{--glass-bg:var\(--surface-chrome\)/);
    expect(css).toMatch(/@media \(prefers-reduced-transparency:reduce\),\(prefers-contrast:more\)\{\s*:root,:root\[data-theme="light"\]\{--glass-bg:var\(--surface-chrome\);--glass-edge:var\(--border-line\);--glass-filter:none;\}/);
  });

  it('niente sfumatura sotto la barra: coprirebbe quello che passa dietro il vetro', () => {
    expect(css).not.toMatch(/\.tabfade/);
  });
});

/**
 * Scorrere col dito sulla barra delle tab (trascina-tab.ts): la barra deve
 * tenersi il gesto, la pastiglia alzata deve stare dietro al dito, e con
 * "riduci movimento" si sposta senza molla ne' ingrandimento.
 */
describe('styles.css — la barra si scorre col dito', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  // Tutte le regole con esattamente quel selettore, una dopo l'altra.
  const regola = (sel: string) =>
    (css.match(new RegExp('(?:^|[}\\n])' + sel.replace(/[.()]/g, '\\$&') + '\\{[^}]*\\}', 'g')) ?? []).join('');

  it('la barra si tiene il gesto e non apre il menu del link alla pressione lunga', () => {
    const r = regola('ion-tab-bar.tabbar');
    expect(r).toContain('touch-action:none');
    expect(r).toContain('-webkit-touch-callout:none');
  });

  it('alzata, la pastiglia e\' piu\' grande e segue il dito piu\' svelta di quanto torni giu\'', () => {
    const alzata = regola('.tabbar.trascina .pill');
    const posata = regola('.tabbar .pill');
    expect(Number(alzata.match(/scale:([0-9.]+)/)?.[1])).toBeGreaterThan(1);
    const durata = (r: string) => Number(r.match(/transition:translate ([0-9.]+)s/)?.[1]);
    expect(durata(alzata)).toBeLessThan(durata(posata));
    expect(durata(alzata)).toBeLessThanOrEqual(0.15);
  });

  it('la pastiglia si sposta con translate, non con transform: scale si compone dopo transform e ne moltiplicherebbe lo spostamento', () => {
    // Con transform, a destra la lente ingrandita (x1,12) finiva a 12% del percorso dal dito
    // (circa 30 px su cinque tab) e sporgeva dalla barra. translate si applica dopo scale.
    for (const sel of ['.tabbar .pill.p1', '.tabbar-3 .pill.p2', '.tabbar-4 .pill.p3', '.tabbar-5 .pill.p4']) {
      expect(regola(sel), sel).toMatch(/translate:\d+% 0/);
      expect(regola(sel), sel).not.toContain('transform');
    }
    expect(regola('.tabbar .pill')).toContain('transition:translate ');
    expect(regola('.tabbar.trascina .pill')).toContain('transition:translate ');
    expect(css).not.toMatch(/\.tabbar[^{]*\.pill[^{]*\{[^}]*transform:translateX/);
  });

  it('durante il gesto il colore sta solo sotto la lente, non anche sulla tab da cui si e\' partiti', () => {
    expect(regola('.tabbar.trascina ion-tab-button.tabbtn.tab-selected:not(.sotto-lente)')).toContain('color:var(--label-3)');
    expect(regola('.tabbar.trascina ion-tab-button.tabbtn.tab-selected:not(.sotto-lente)')).toContain('--color-selected:var(--label-3)');
  });

  it('con "riduci movimento" niente molla e niente lente', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.tabbar \.pill,\.tabbar\.trascina \.pill,\.tabbar \.tabbtn \.ic\{transition:none;\}\.tabbar\.trascina \.pill,\.tabbar \.tabbtn\.sotto-lente \.ic,\.tabbar \.tabbtn:active \.ic\{scale:none;\}\}/);
  });
});

/**
 * La testata come la barra di navigazione di iOS: freccia e icone sono solo
 * il segno, d'accento, senza riquadro ne' ombra (l'ombra sotto il
 * riempimento semitrasparente, su iPhone, faceva una sfumatura). Dentro una
 * toolbar Ionic le colorerebbe come il titolo: --ion-toolbar-color, messo
 * solo su di loro, le riporta all'accento.
 */
describe('styles.css — la testata come la barra di iOS', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  for (const sel of ['ion-button.navicon', 'ion-back-button']) {
    it(`${sel}: solo il segno, d'accento, 44px da toccare`, () => {
      const r = regola(sel);
      expect(r).toContain('--ion-toolbar-color:var(--accent)');
      expect(r).toContain('--color:var(--accent)');
      expect(r).toContain('--background:transparent');
      expect(r).toMatch(/width:44px;height:44px;/);
      expect(r).not.toMatch(/box-shadow:var|border:1px|--border-width:1px/);
    });
  }

  it('il primo e l\'ultimo segno stanno a filo del contenuto', () => {
    expect(css).toContain('ion-buttons[slot=end] > .navicon:last-child{margin-right:-11px;}');
    expect(css).toContain('ion-buttons[slot=start] > ion-back-button:first-child,ion-buttons[slot=start] > .navicon:first-child{margin-left:-11px;}');
  });
});

/**
 * Le liste iOS delle tab prendono i colori del tema: Ionic, senza la sua
 * palette scura, userebbe grigi pensati per il fondo bianco (sottotitoli,
 * note, intestazioni quasi neri sul tema scuro). E il reset in cima al file
 * toglie ai componenti i loro margini: quelli che servono stanno qui.
 */
describe('styles.css — le liste iOS delle tab', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('testi secondari, note e intestazioni coi colori del tema', () => {
    expect(regola('.liste-ios ion-label p')).toContain('color:var(--label-2)');
    expect(regola('.liste-ios ion-note')).toContain('color:var(--label-2)');
    expect(regola('.liste-ios ion-note.valore')).toContain('color:var(--label)');
    expect(regola('.liste-ios ion-list-header.sezione')).toContain('--color:var(--label)');
    expect(regola('.liste-ios ion-item')).toContain('--background:var(--surface-card)');
  });

  it('i badge di stato hanno il loro spazio, che il reset toglierebbe', () => {
    expect(regola('.liste-ios ion-badge.stato')).toContain('padding:4px 8px');
  });

  it('le liste raggruppate stanno nei 16px di .wrap, senza il margine in piu\' di Ionic', () => {
    expect(css).toContain('.liste-ios ion-list.list-inset,.liste-ios ion-accordion-group.accordion-group-expand-inset{margin:0 0 20px;');
  });
});

/**
 * La barra come quella di Instagram: pillola di sole icone, larga quanto le
 * sue icone, che scorrendo in giu' si stringe (riduci-barra.ts). Ridotta resta
 * una barra da toccare: il bersaglio non scende sotto i 44 pt delle HIG.
 */
describe('styles.css — la barra come quella di Instagram', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const num = (token: string) => parseFloat(css.match(new RegExp(`--${token}:\\s*([0-9.]+)`))![1]);

  it('ridotta, ogni tasto resta almeno 44 x 44', () => {
    expect(num('tabbar-ridotta')).toBeLessThan(1);
    expect(num('tabbar-h') * num('tabbar-ridotta')).toBeGreaterThanOrEqual(44);
    expect(num('tabbtn-w') * num('tabbar-ridotta')).toBeGreaterThanOrEqual(44);
  });

  it('si stringe con scale verso il fondo, con una transizione, e col focus da tastiera torna intera', () => {
    expect(css).toContain('.tabbar.ridotta{scale:var(--tabbar-ridotta);}');
    expect(css).toContain('.tabbar.ridotta:has(.ion-focused){scale:1;}');
    expect(css).toMatch(/\.tabbar\{[^}]*transform-origin:50% 100%/);
    expect(css).toMatch(/\n\.tabbar\{transition:[^}]*scale \.38s/);
  });

  it('larga quanto le sue cinque icone, non quanto lo schermo; la pillola della sessione uguale', () => {
    expect(css).toMatch(/--tabbar-w:\s*calc\(5 \* var\(--tabbtn-w\)\)/);
    // La barra e' content-box: il suo max-width conta solo i tasti. La pillola
    // (border-box) e' larga quanto la barra intera, bordo compreso.
    expect(css).toMatch(/\.tabbar\{[^}]*max-width:var\(--tabbar-w\)/);
    expect(css).toMatch(/--tabbar-outer-w:\s*calc\(var\(--tabbar-w\)\s*\+\s*var\(--tabbar-pad\)\s*\*\s*2\s*\+\s*2px\)/);
    expect(css).toMatch(/\.sessionpill\{[^}]*max-width:var\(--tabbar-outer-w\)/);
  });

  it('il nome della tab non si vede ma non e\' tolto allo screen reader', () => {
    const r = css.match(/\.tabbar \.tabbtn \.tablabel\{[^}]*\}/)?.[0] ?? '';
    expect(r).toContain('clip-path:inset(50%)');
    expect(r).not.toContain('display:none');
  });

  it('con la barra ridotta la pillola della sessione scende con lei', () => {
    expect(css).toContain(':root.barra-ridotta .sessionpill:not(.senza-barra){transform:translateY(calc(-1 * (var(--tabbar-outer) * var(--tabbar-ridotta) + 10px)));}');
  });
});

/**
 * Le pagine interne parlano come le tab: le intestazioni di sezione sono
 * titoli (non etichette in maiuscoletto), i gruppi sono liste inset unite, le
 * azioni dentro un gruppo sono righe in accento, non tasti pieni.
 */
describe('styles.css — le pagine interne come le tab', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('l\'intestazione di sezione e\' quella delle tab: grande, in grassetto, senza maiuscoletto', () => {
    const r = regola('.sectiontitle');
    expect(r).toContain('font-size:var(--text-2xl)');
    expect(r).toContain('font-weight:700');
    expect(r).toContain('color:var(--label)');
    expect(r).not.toContain('text-transform');
    expect(regola('.shop-group-tit')).toContain('font-size:var(--text-2xl)');
  });

  it('un gruppo e\' un riquadro solo, con le righe separate da una linea, non card staccate', () => {
    const r = regola('.grouplist');
    expect(r).toContain('gap:0');
    expect(r).toContain('border-radius:var(--r-lg)');
    expect(r).toContain('border:1px solid var(--border-line)');
    expect(css).toContain('.grouplist ion-item.cardrow,.grouplist ion-item-sliding.cardrow ion-item{--border-radius:0;--inner-border-width:0 0 1px 0;');
    expect(regola('.shop-list')).toContain('gap:0');
  });

  it('le azioni dentro un gruppo o un riquadro sono righe in accento', () => {
    expect(regola('ion-item.riga-azione')).toContain('--color:var(--accent)');
    const r = regola('ion-button.azione-riquadro');
    expect(r).toContain('--background:transparent');
    expect(r).toContain('--color:var(--accent)');
    expect(regola('ion-button.setadd')).toContain('--color:var(--accent)');
    expect(regola('ion-button.setadd')).not.toContain('dashed');
  });

  it('"Riordina" e "Svuota" sono azioni di testo in accento, come Modifica/Fine su iOS', () => {
    const r = regola('ion-button.shop-clear,ion-button.riordina-btn');
    expect(r).toContain('--background:transparent');
    expect(r).toContain('--color:var(--accent)');
    expect(r).toContain('min-height:44px');
  });

  it('il titolo del riquadro della serie a blocchi e\' un titolo, non un maiuscoletto d\'accento', () => {
    const r = regola('.cluster-cap');
    expect(r).toContain('color:var(--label)');
    expect(r).not.toContain('text-transform');
  });

  it('riquadri e card hanno il raggio e il bordo delle liste, senza ombra', () => {
    for (const sel of ['.infocard', '.history-empty', '.ex', '.meal']) {
      const r = regola(sel);
      expect(r, sel).toContain('border-radius:var(--r-lg)');
      expect(r, sel).not.toContain('box-shadow');
    }
  });
});

/**
 * Il piano e il pasto del builder come moduli di iOS: il meno rosso toglie, la
 * riga distruttiva e' rossa, le righe dentro i contenitori del trascinamento
 * hanno la loro linea (Ionic gliela toglierebbe) e la freccia delle
 * alternative gira quando si aprono.
 */
describe('styles.css — la dieta del builder come moduli di iOS', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });

  it('togliere e rimuovere sono rossi, come in iOS', () => {
    expect(css).toMatch(/ion-button\.togli\{[^}]*--color:var\(--state-danger-text\)/);
    expect(css).toMatch(/\.liste-ios ion-item\.riga-distruttiva\{[^}]*--color:var\(--state-danger-text\)/);
    expect(css).toMatch(/(?:^|\n)ion-item-option\.elimina\{[^}]*--background:var\(--state-danger\)/);
    // Una regola sola per l'"Elimina" che compare scorrendo: prima erano tre, una per tipo di riga.
    expect(css).not.toMatch(/ion-item-sliding\.[\w-]+ ion-item-option\{/);
  });

  it('le righe nei contenitori del trascinamento hanno la linea, l\'ultima della lista no', () => {
    expect(css).toContain('.dieta-builder ion-list.list-inset .slotdrop > ion-item,.dieta-builder ion-list.list-inset .draglist > ion-item{--inner-border-width:0 0 .55px 0;}');
    expect(css).toContain('.dieta-builder ion-list.list-inset > .slotdrop:last-child > ion-item,.dieta-builder ion-list.list-inset > .draglist:last-child > ion-item:last-child{--inner-border-width:0;}');
  });

  it('la freccia delle alternative gira quando si aprono', () => {
    expect(css).toContain('.dieta-builder .chevron.aperta{rotate:180deg;}');
  });
});

/**
 * I moduli di iOS fuori dalla dieta: campi con l'etichetta nella riga, numeri e
 * date a destra, "Esci" d'accento e i protocolli con il badge delle liste.
 */
describe('styles.css — i moduli di iOS', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('i campi delle liste sono di tutte le liste iOS, non solo della dieta', () => {
    expect(regola('.liste-ios ion-input,.liste-ios ion-select')).toContain('--placeholder-color:var(--label-3)');
    expect(css).not.toMatch(/\.dieta-builder ion-input\{/);
  });

  it('numeri e date stanno a destra, con le cifre tabellari', () => {
    expect(regola('.liste-ios ion-input.a-destra .native-input')).toContain('text-align:right');
    const data = regola('.liste-ios input.data-riga');
    expect(data).toContain('text-align:right');
    expect(data).toContain('min-height:44px');
  });

  it('"Esci" e\' d\'accento, non rosso: e\' un\'azione, non una distruzione', () => {
    expect(regola('.liste-ios ion-item.riga-esci')).toContain('--color:var(--accent)');
  });

  it('nei protocolli lo stato e\' il badge delle liste e "Attiva" un tasto di testo da 44', () => {
    expect(regola('.protocol-row ion-badge.stato')).toContain('--background:var(--accent)');
    expect(regola('.protocol-row ion-badge.stato.bozza')).toContain('--color:var(--label-2)');
    const attiva = regola('ion-button.attiva-btn');
    expect(attiva).toContain('--color:var(--accent)');
    expect(attiva).toContain('min-height:44px');
    expect(css).not.toContain('.protocol-status');
    expect(css).not.toContain('delete-session-btn');
  });

  it('il PDF scelto ha la spunta verde', () => {
    expect(regola('.liste-ios app-icona.file-segno.scelto')).toContain('color:var(--state-success)');
  });

  it('il campo del testo chiuso sparisce davvero: hidden da solo perde contro il display dell\'ion-item', () => {
    expect(regola('.liste-ios ion-item.fonte-campo[hidden]')).toContain('display:none');
  });
});


/**
 * La barra in basso dell'allenamento ("Inizia", "Fatta") e' la barra delle
 * tab: stessi margini, stessa pillola di vetro, stesso tasto alto quanto i
 * suoi, e si riduce scorrendo della stessa misura e con la stessa curva.
 */
describe('styles.css — la barra in basso dell\'allenamento come la barra delle tab', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('galleggia dove sta la barra delle tab, staccata dal fondo e dai lati come lei', () => {
    const tab = regola('.tabbar');
    const b = regola('ion-footer.barra-azione');
    for (const d of ['position:fixed', 'left:16px', 'right:16px', 'bottom:var(--tabbar-gap)', 'z-index:60']) {
      expect(tab).toContain(d);
      expect(b).toContain(d);
    }
    // Il contenuto le passa sotto: niente fondo pieno, e i tocchi fuori dalla pillola vanno alla pagina.
    expect(b).toContain('background:transparent');
    expect(b).toContain('pointer-events:none');
  });

  it('la barra e\' il suo tasto: alto quanto quelli della barra delle tab, con la sua ombra, senza bordo ne\' imbottitura', () => {
    const v = regola('ion-footer.barra-azione .barra-pillola');
    for (const d of ['padding:0', 'border-radius:var(--r-pill)', 'transform-origin:50% 100%', 'pointer-events:auto']) {
      expect(v).toContain(d);
    }
    expect(v).not.toContain('border:');
    expect(v).not.toContain('background');
    const tasto = regola('ion-footer.barra-azione ion-button.setdone');
    expect(tasto).toContain('min-height:var(--barra-azione-h)');
    expect(tasto).toContain('--box-shadow:var(--shadow-float)');
    expect(css).toMatch(/--barra-azione-h:\s*var\(--tabbar-h\);/);
    expect(css).toMatch(/\.tabbar\{[^}]*var\(--shadow-float\)/);
  });

  it('si riduce come la barra delle tab, e col focus da tastiera torna intera', () => {
    expect(regola('ion-footer.barra-azione.ridotta .barra-pillola')).toContain('scale:var(--tabbar-ridotta)');
    expect(regola('ion-footer.barra-azione.ridotta .barra-pillola:has(.ion-focused)')).toContain('scale:1');
    expect(regola('ion-footer.barra-azione .barra-pillola')).toContain('transition:scale .38s cubic-bezier(0.32,0.72,0,1)');
    expect(regola('ion-footer.barra-azione.ridotta .fine-recupero'))
      .toContain('transform:translateY(calc(var(--barra-azione-h) * (1 - var(--tabbar-ridotta))))');
  });

  it('dentro la pagina compare e se ne va sul posto, in fretta (dal fondo la porta la transizione), e con la tastiera se ne va', () => {
    // Niente piu' arrivo dal fondo a ogni comparsa: quello lo fa la transizione
    // di pagina (page-transition.ts), insieme alla pagina.
    expect(css).not.toContain('barra-entra');
    expect(regola('ion-footer.barra-azione')).toContain('animation:barra-compare .2s cubic-bezier(.23,1,.32,1)');
    expect(css).toContain('@keyframes barra-compare{from{opacity:0;translate:0 8px;}}');
    expect(regola('ion-footer.barra-azione.barra-via')).toContain('animation:barra-via .15s ease-out forwards');
    expect(css).toContain('@keyframes barra-via{to{opacity:0;translate:0 8px;}}');
    expect(regola('ion-footer.barra-azione.con-tastiera')).toContain('display:none');
    expect(regola('ion-footer.barra-azione .fine-recupero,.apptoast')).toContain('color:var(--label)');
    expect(regola('ion-footer.barra-azione .fine-recupero app-icona,.apptoast app-icona')).toContain('color:var(--state-success)');
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{ion-footer\.barra-azione,ion-footer\.barra-azione\.barra-via\{animation:none;\}/);
  });

  it('durante il recupero cede il posto alla fascia dissolvendosi li\', e torna allo stesso modo; la fascia se ne va dissolvendosi', () => {
    expect(regola('ion-footer.barra-azione')).toContain('transition:opacity .2s ease-out,visibility 0s');
    const ceduta = regola('ion-footer.barra-azione.ceduta');
    for (const d of ['opacity:0', 'visibility:hidden', 'transition:opacity .15s ease-out,visibility 0s .15s']) expect(ceduta).toContain(d);
    // Lo spazio in fondo resta (il contenuto non salta), e lo dice la fascia, piu' alta.
    expect(regola(':root.con-fascia ion-content.con-barra')).toContain('--coperto-base:calc(var(--restbar-h) + var(--tabbar-gap))');
    expect(regola('app-rest-bar.fascia-via')).toContain('animation:fascia-via .15s ease-out forwards');
    expect(css).toContain('@keyframes fascia-via{to{opacity:0;}}');
  });

  it('la pillola della sessione arriva e se ne va con la barra delle tab, con la sua curva e la sua durata', () => {
    const curva = '.42s cubic-bezier(0.32,0.72,0,1)';
    expect(css).toContain(`\n.tabbar{transition:transform ${curva}`);
    expect(css).toContain(`\n.sessionpill{animation:pillola-entra ${curva};}`);
    expect(regola('.sessionpill.pillola-via')).toContain(`animation:pillola-via ${curva} forwards`);
    // translate, non transform: transform tiene la pillola sopra la barra.
    expect(css).toContain('@keyframes pillola-entra{from{translate:0 calc(var(--tabbar-outer) + var(--tabbar-gap) + 28px + 54px);opacity:0;}}');
    expect(css).toContain('@keyframes pillola-via{to{translate:0 calc(var(--tabbar-outer) + var(--tabbar-gap) + 28px + 54px);opacity:0;}}');
    expect(css).toContain('@media (prefers-reduced-motion: reduce){.sessionpill{transition:none;animation:none;}.sessionpill.pillola-via{animation:fascia-via .15s ease-out forwards;}}');
  });

  it('il contenuto tiene sotto la barra con l\'aria della barra delle tab, e di piu\' con "Recupero finito"', () => {
    const base = css.match(/(?:^|\n)ion-content\{[^}]*--padding-bottom:([^;]+);/)![1];
    expect(regola(':root ion-content.con-barra')).toContain(`--padding-bottom:${base.replace('var(--tabbar-outer)', 'var(--barra-azione-h)')}`);
    expect(regola(':root ion-content.con-barra')).toContain('--coperto-base:calc(var(--barra-azione-h) + var(--tabbar-gap))');
    expect(regola(':root ion-content.con-barra.con-fine-recupero')).toContain('+ 42px');
  });
});

/**
 * Comparire e svanire: quello che cambia sul posto si dissolve invece di
 * esserci e non esserci in un fotogramma, e le due viste di una pagina si
 * incrociano. Solo opacita' (e un poco di sfocato nell'incrocio): niente
 * spostamenti, cosi' vale anche con "riduci movimento".
 */
describe('styles.css — dissolvenze', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });

  it('comparire e svanire sono solo opacita\'', () => {
    expect(css).toContain('@keyframes compare{from{opacity:0;}}');
    expect(css).toContain('@keyframes svanisce{to{opacity:0;}}');
    expect(css).toContain('\n.svanisce{animation:svanisce .15s ease-out forwards;pointer-events:none;}');
  });

  it('elenco e slider si incrociano: la vecchia esce in fretta, la nuova arriva decelerando, tutte e due un poco sfocate', () => {
    expect(css).toContain('::view-transition-old(root){animation:vista-via .16s ease-out both;}');
    expect(css).toContain('::view-transition-new(root){animation:vista-entra .28s cubic-bezier(0.16,1,0.3,1) both;}');
    expect(css).toContain('@keyframes vista-via{to{opacity:0;filter:blur(4px);}}');
    expect(css).toContain('@keyframes vista-entra{from{opacity:0;filter:blur(4px);}}');
  });

  it('il colore dei tasti passa, "Vai" diventa verde passando, "Recupero finito" e gli errori compaiono', () => {
    expect(css).toContain('ion-button.setdone::part(native){transition:background-color .2s ease-out,color .2s ease-out;}');
    expect(css).toContain('\n.restbar .restbar-time{transition:color .3s ease-out;}');
    expect(css).toContain('\nion-footer.barra-azione .fine-recupero{animation:compare .2s ease-out;}');
    expect(css).toContain('\n.autherror{animation:compare .2s ease-out;}');
  });
});

/**
 * Andamento: il grafico in una ion-card con la veste delle altre card, la
 * testata nell'ordine giusto (Ionic in iOS la gira), il riquadro che si legge
 * col dito senza bloccare lo scorrimento, e le misure mai prese leggibili.
 */
describe('styles.css — Andamento', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('la card ha il raggio e il bordo delle altre, e non l\'ombra di Ionic', () => {
    const r = regola('ion-card.andamento-card');
    expect(r).toContain('border-radius:var(--r-lg)');
    expect(r).toContain('border:1px solid var(--border-line)');
    expect(r).toContain('box-shadow:none');
  });

  it('nella testata il nome viene prima del valore', () => {
    expect(regola('ion-card.andamento-card ion-card-header')).toContain('flex-direction:column;');
  });

  it('il grafico si trascina in orizzontale e la pagina scorre ancora in verticale', () => {
    const r = regola('.andamento-piano');
    expect(r).toContain('touch-action:pan-y');
    expect(r).toContain('user-select:none');
    expect(regola('.andamento-piano:focus-visible')).toContain('var(--accent)');
  });

  it('linea sottile, griglia a filo, testi coi colori del tema', () => {
    expect(regola('.andamento-piano .linea')).toContain('stroke-width:2;');
    expect(regola('.andamento-piano .griglia')).toContain('stroke:var(--separator)');
    expect(regola('.andamento-piano .asse')).toContain('fill:var(--label-3)');
    expect(regola('.andamento-piano .pallino')).toContain('stroke:var(--surface-card)');
  });

  it('una misura senza dati non sparisce sotto le opacita\' di Ionic', () => {
    expect(regola('.andamento ion-list.andamento-misure ion-radio.radio-disabled')).toContain('opacity:1');
  });

  // Un segno del grafico che porta un dato deve stare a 3:1 dalla card (WCAG 1.4.11), in tutti e due i temi.
  // Le pesate erano --label-3 a opacita' .55: in chiaro 2,15:1, e si perdevano sul bianco.
  describe('le pesate si vedono anche in chiaro', () => {
    const luce = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrasto = (a: string, b: string) => {
      const [chiaro, scuro] = [luce(a), luce(b)].sort((x, y) => y - x);
      return (chiaro + 0.05) / (scuro + 0.05);
    };
    /** Il valore di un token nel tema scuro (:root) o in quello chiaro. */
    const token = (nome: string, tema: 'scuro' | 'chiaro') => {
      const blocco = tema === 'scuro'
        ? css.slice(css.indexOf(':root {'), css.indexOf(':root[data-theme="light"] {'))
        : css.slice(css.indexOf(':root[data-theme="light"] {'));
      const m = blocco.match(new RegExp(`--${nome}:\\s*(#[0-9a-fA-F]{6})`));
      if (!m) throw new Error(`--${nome} non trovato nel tema ${tema}`);
      return m[1];
    };

    it('il punto grigio sta a 3:1 dalla card, nel tema scuro e nel chiaro', () => {
      for (const tema of ['scuro', 'chiaro'] as const) {
        expect(contrasto(token('ink-subdued', tema), token('surface-card', tema))).toBeGreaterThanOrEqual(3);
      }
    });

    it('e lo usano il punto e la sua voce in legenda, senza un\'opacita\' sopra', () => {
      const punto = regola('.andamento-piano .pesata');
      expect(punto).toContain('fill:var(--ink-subdued)');
      expect(punto).not.toContain('opacity');
      const voce = regola('.andamento-card .leggenda i.p');
      expect(voce).toContain('background:var(--ink-subdued)');
      expect(voce).not.toContain('opacity');
      expect(voce).toContain('width:8px;height:8px');
    });
  });

  it('il massimale nel foglio si legge come Andamento: si tocca in orizzontale, la pagina scorre ancora in verticale', () => {
    const r = regola('.storia-piano');
    expect(r).toContain('touch-action:pan-y');
    expect(r).toContain('user-select:none');
    expect(regola('.storia-piano:focus-visible')).toContain('var(--accent)');
    expect(regola('.storia-massimale .mirino')).toContain('stroke:var(--label-3)');
  });
});

/**
 * Gli avvisi dell'app sono la pillola di "Recupero finito": le regole del
 * vetro sono le stesse (un selettore solo per tutte e due), compaiono con la
 * stessa dissolvenza, stanno sopra la barra senza prendere i tocchi.
 */
describe('styles.css — gli avvisi come "Recupero finito"', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('stessa pillola: forma, vetro, colori e spunta sono le regole di "Recupero finito"', () => {
    expect(regola('.fine-recupero,.apptoast')).toContain('font-size:var(--text-sm);font-weight:600;');
    const vetro = regola('ion-footer.barra-azione .fine-recupero,.apptoast');
    for (const p of ['border-radius:var(--r-pill)', 'background:var(--glass-bg)', 'backdrop-filter:var(--glass-filter)', 'height:32px', 'padding:0 14px']) {
      expect(vetro).toContain(p);
    }
    expect(regola('.apptoast.errore app-icona')).toContain('color:var(--state-danger-text)');
  });

  it('alta quanto lei, ma un testo lungo va a capo; compare con la stessa dissolvenza', () => {
    const r = regola('.apptoast');
    expect(r).toContain('min-height:32px');
    expect(r).toContain('height:auto');
    expect(r).toContain('animation:compare .2s ease-out');
  });

  it('galleggia sopra tutto senza prendere i tocchi; senza barre sta in fondo, sopra la zona sicura', () => {
    const r = regola('.apptoast-posto');
    expect(r).toContain('position:fixed');
    expect(r).toContain('pointer-events:none');
    expect(r).toContain('bottom:calc(var(--ion-safe-area-bottom,0px) + 16px)');
    expect(css).not.toContain('ion-toast.apptoast');
  });
});

/**
 * Il tasto a parole della testata ("Salva", "Fatto"): prima erano icone senza nome.
 * Resta un bersaglio da 44 pt, col testo dell'accento, anche dentro ion-buttons
 * (dove Ionic lo riporta a 32 px di altezza minima).
 */
describe('styles.css — il tasto a parole della testata', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('alto almeno 44, col testo dell\'accento e senza maiuscole forzate', () => {
    const r = regola('ion-button.navtesto');
    expect(r).toContain('min-height:44px');
    expect(r).toContain('height:44px');
    expect(r).toContain('min-width:44px');
    expect(r).toContain('--color:var(--accent)');
    expect(r).toContain('text-transform:none');
  });

  it('dentro ion-buttons Ionic non gli riporta l\'altezza minima a 32', () => {
    expect(regola('ion-buttons ion-button.navtesto:not(.button-round)')).toContain('min-height:44px');
  });
});

/**
 * Tocco e movimento uguali dappertutto: cosa succede sotto il dito e quanto
 * dura, deciso una volta nei token e non regola per regola. Prima ogni stato
 * premuto aveva il suo numero (da .90 a .97), il passaggio del puntatore
 * restava acceso sul telefono dopo un tocco, la molla superava il traguardo
 * del 10% (25 px sulla pastiglia della barra) e il cambio di livello del
 * builder durava 320 ms.
 */
describe('styles.css — tocco e movimento', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';
  const numero = (token: string) => {
    const m = css.match(new RegExp(`--${token}:\\s*(\\.?[0-9.]+)\\s*;`));
    if (!m) throw new Error(`token --${token} non trovato`);
    return parseFloat(m[1]);
  };

  it('le misure del tocco sono due, e quella dei bersagli piccoli stringe di piu\'', () => {
    expect(numero('press-scale')).toBeGreaterThanOrEqual(0.95);
    expect(numero('press-scale')).toBeLessThan(1);
    expect(numero('press-scale-small')).toBeLessThan(numero('press-scale'));
    expect(numero('press-scale-small')).toBeGreaterThanOrEqual(0.9);
  });

  it('ogni stato premuto che stringe usa un token, non un numero suo', () => {
    // La sola eccezione e' il segno grafico del grasso (.9 in un ::before), che non e' un tocco.
    const premuti = [...css.matchAll(/:active[^{]*\{[^}]*transform:\s*scale\((var\([^)]*\)|[^)]*)\)/g)].map(m => m[1]);
    expect(premuti.length).toBeGreaterThanOrEqual(8);
    for (const valore of premuti) expect(valore).toMatch(/^var\(--press-scale(-small)?\)$/);
  });

  it('il passaggio del puntatore c\'e\' solo dove c\'e\' un puntatore, non resta acceso dopo un tocco sul telefono', () => {
    // Ogni regola :hover sta dentro @media (hover:hover).
    const senzaNote = css.replace(/\/\*[^]*?\*\//g, '');
    const fuori = senzaNote.replace(/@media \(hover:hover\)\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
    expect(fuori).not.toMatch(/:hover/);
    expect(css).toMatch(/@media \(hover:hover\)\{[^]*\.ex-chip\.rest:hover/);
  });

  it('la molla supera il traguardo di poco: la seconda tangente non va oltre 1,35', () => {
    const m = css.match(/--spring:\s*cubic-bezier\(([^)]*)\)/);
    expect(m).not.toBeNull();
    const y1 = parseFloat(m![1].split(',')[1]);
    expect(y1).toBeGreaterThan(1);
    expect(y1).toBeLessThanOrEqual(1.35);
  });

  it('il cambio di livello del builder dura meno di 300 ms, con la curva delle pagine', () => {
    const r = regola('.livello');
    const ms = parseFloat(r.match(/animation:livello-avanti\s+([0-9.]+)s/)![1]) * 1000;
    expect(ms).toBeLessThan(300);
    expect(ms).toBeGreaterThanOrEqual(180);
    expect(r).toContain('cubic-bezier(0.32,0.72,0,1)');
  });

  it('una tab premuta stringe l\'icona, ma non sotto la lente, che la ingrandisce', () => {
    const r = regola('.tabbar .tabbtn:active:not(.sotto-lente) .ic');
    expect(r).toContain('scale:var(--press-scale-small)');
  });
});

/**
 * La percentuale del massimale sulla card: sul chip del bilanciere, in una
 * colonna a destra della tabella e in fondo alle righe chiuse. Senza la colonna
 * in piu' la cella andrebbe a capo come una riga nuova.
 */
describe('styles.css — la percentuale del massimale sulla card', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('la tabella ha una colonna in piu\' solo sulle righe che hanno la percentuale', () => {
    const r = regola('.piano-riga.con-pct');
    expect(r).toMatch(/grid-template-columns:28px repeat\(var\(--colonne, 1\), minmax\(0, 1fr\)\) auto;/);
    // La regola base resta senza: le righe dei cluster non la mostrano.
    expect(regola('.piano-riga')).not.toContain('auto');
  });

  it('le percentuali hanno le cifre tabellari e il colore secondario, come gli altri numeri di contorno', () => {
    expect(regola('.ex-chip.rm .rm-pct')).toContain('font-variant-numeric:tabular-nums');
    expect(regola('.setline-pct')).toContain('font-variant-numeric:tabular-nums');
    expect(regola('.setline-pct')).toContain('color:var(--label-3)');
    expect(regola('.piano-riga > span.piano-pct')).toContain('color:var(--label-3)');
    expect(regola('.piano-riga > span.piano-pct')).toContain('text-align:right');
  });

  it('il chip del bilanciere con la percentuale tiene il respiro dell\'icona, come quello del recupero', () => {
    expect(regola('.ex-chip.rm')).toContain('gap:5px');
  });
});

/**
 * La scala dei pesi nel foglio del massimale: un punto per peso su una riga
 * dall'80 al 100%. I punti sono segni che portano un dato: larghi almeno 8 px,
 * a 3:1 dalla card, con l'anello del colore della card come nei grafici.
 */
describe('styles.css — la scala dei pesi', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('i punti sono larghi almeno 8 px, con l\'anello della card e il colore del segno secondario', () => {
    const r = regola('.scala-punto');
    expect(r).toContain('width:8px;height:8px');
    expect(r).toContain('background:var(--ink-subdued)');
    expect(r).toContain('box-shadow:0 0 0 2px var(--surface-card)');
    expect(regola('.scala-punto.scelto')).toContain('background:var(--accent)');
  });

  it('la riga e il pieno sono sottili e dello stesso spessore', () => {
    expect(regola('.scala-riempi')).toContain('height:4px');
    expect(css).toContain('.scala-pista::before{content:"";position:absolute;left:0;right:0;top:30px;height:4px;');
  });

  it('le etichette hanno le cifre tabellari e non vanno a capo', () => {
    const r = regola('.scala-kg');
    expect(r).toContain('font-variant-numeric:tabular-nums');
    expect(r).toContain('white-space:nowrap');
  });

  it('la tacca del massimale sta sul 100%, o sul bordo se nessun peso lo supera; la scritta finisce sotto la tacca', () => {
    expect(regola('.scala-massimale')).toContain('position:absolute');
    expect(regola('.scala-massimale.in-fondo')).toContain('left:auto;right:0');
    expect(regola('.scala-assi')).toContain('position:relative');
    const r = regola('.scala-assi-massimale');
    expect(r).toContain('position:absolute');
    expect(r).toContain('transform:translateX(-100%)');
    expect(r).toContain('white-space:nowrap');
  });

  it('il peso e, sotto, percentuale e ripetizioni: una colonna a destra che non si restringe', () => {
    expect(regola('.carico-num')).toContain('flex-direction:column');
    expect(regola('.carico-num')).toContain('flex-shrink:0');
    expect(regola('.carico-meta')).toContain('white-space:nowrap');
  });

  it('la spunta della tabella "peso di lavoro" occupa sempre lo stesso spazio e non si restringe: i pesi restano in colonna', () => {
    const r = regola('.rip-spunta');
    expect(r).toContain('width:18px');
    expect(r).toContain('flex-shrink:0');
  });

  it('nella tabella "peso di lavoro" il peso sta a destra, accanto alla spunta, e non al centro fra il nome e la spunta', () => {
    expect(regola('.rip-peso .carico-num')).toContain('margin-inline-start:auto');
    expect(regola('.rip-peso .carico-voce')).toContain('gap:9px');
  });

  it('le righe del peso di lavoro e la loro lista si disegnano come quelle delle fonti', () => {
    expect(css).toContain('.scelta-sheet ion-item.scelta-opt,.scelta-sheet ion-item.rip-peso{');
    expect(css).toContain('ion-list.carico-lettura,ion-list.rip-pesi{');
  });
});

/**
 * Il calendario degli allenamenti: la riga del mese nella Scheda (un puntino per
 * giorno) e il foglio dove si fissano i giorni. Lo stato di un giorno non e' mai
 * dato dal colore soltanto: c'e' un segno (pieno, anello, tratteggio, alone) e
 * un testo per chi non lo vede.
 */
describe('styles.css — il calendario degli allenamenti', () => {
  let css = '';
  beforeAll(async () => {
    const nome = 'node:fs';
    const fs = await import(/* @vite-ignore */ nome);
    css = fs.readFileSync('src/styles.css', 'utf8');
  });
  const regola = (sel: string) => css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.()[\]>+:"=-]/g, '\\$&') + '\\{[^}]*\\}'))?.[0] ?? '';

  it('ogni stato ha il suo punto nella riga del mese: pieno, anello, tratteggio, punto minuscolo', () => {
    expect(regola('.cal-punto[data-stato="fatto"]')).toContain('background:var(--accent)');
    expect(regola('.cal-punto[data-stato="oggi"]')).toContain('border:1.5px solid var(--accent)');
    expect(regola('.cal-punto[data-stato="in-programma"]')).toContain('border:1.5px solid var(--accent)');
    expect(regola('.cal-punto[data-stato="saltato"]')).toContain('border:1.5px dashed var(--ink-subdued)');
    expect(regola('.cal-punto[data-stato="riposo"]')).toContain('width:4px;height:4px;margin:3px');
    expect(regola('.cal-punto[data-stato="vuoto"]')).toContain('visibility:hidden');
  });

  it('oggi ha l\'alone in qualunque stato, anche nel riposo, dove il punto minuscolo si accende', () => {
    expect(regola('.cal-punto[data-oggi="si"]')).toContain('box-shadow:0 0 0 1.5px var(--surface-card),0 0 0 3px var(--accent)');
    expect(regola('.cal-punto[data-stato="riposo"][data-oggi="si"]')).toContain('background:var(--accent)');
  });

  it('i punti sono larghi 10 px, con 6 px fra l\'uno e l\'altro: l\'alone di oggi (3 px) ci sta senza toccare i vicini', () => {
    expect(regola('.cal-punto')).toContain('width:10px;height:10px');
    expect(css).toContain('.cal-punti{display:grid;grid-template-columns:repeat(7,10px);gap:6px;');
  });

  it('un giorno saltato e\' grigio, non rosso: e\' com\'e\' andata, non un errore', () => {
    expect(regola('.cal-giorno[data-stato="saltato"] .cal-cerchio')).toContain('var(--ink-subdued)');
    expect(css).not.toMatch(/\.cal-[a-z-]*(\[[^\]]*\])?[^{]*\{[^}]*state-danger/);
  });

  it('nel foglio oggi si segna sempre: cerchio tinto, numero e scritta sotto d\'accento', () => {
    // Dopo le regole degli stati, e con la stessa forza: un giorno di riposo da toccare ha il suo fondo, e oggi deve vincere.
    expect(regola('.cal-giorno[data-oggi="si"][data-stato] .cal-cerchio')).toContain('background:var(--accent-dim);color:var(--accent)');
    expect(css.indexOf('.cal-giorno[data-oggi="si"][data-stato] .cal-cerchio')).toBeGreaterThan(css.indexOf('.cal-giorno[data-stato="riposo"].modificabile .cal-cerchio'));
    expect(regola('.cal-giorno[data-oggi="si"] .cal-tag')).toContain('color:var(--accent)');
    // Senza un allenamento da scrivere sotto, oggi ha un punto d'accento, non una parola.
    expect(regola('.cal-giorno[data-oggi="si"] .cal-tag:empty::after')).toContain('background:var(--accent)');
    expect(regola('.cal-giorno[data-oggi="si"][data-stato="fatto"] .cal-cerchio')).toContain('background:var(--accent)');
  });

  it('il giorno scelto ha l\'anello esterno, che non si confonde con lo stato', () => {
    expect(regola('.cal-giorno.scelto .cal-cerchio')).toContain('0 0 0 4px var(--accent)');
  });

  it('i tasti del foglio sono almeno 44 px: giorno, colonna, allenamento, mese', () => {
    for (const sel of ['.cal-giorno', '.cal-colonna', '.cal-scelta', '.cal-freccia']) {
      expect(regola(sel), sel).toMatch(/height:(4[4-9]|[5-9]\d)px/);
    }
  });

  it('l\'allenamento scelto per i giorni e\' acceso con l\'accento; spento, con nessun giorno scelto, si abbassa', () => {
    expect(regola('.cal-scelta[aria-pressed="true"]')).toContain('background:var(--accent)');
    expect(regola('.cal-scelta:disabled')).toContain('opacity:.4');
  });

  it('con "riduci movimento" niente transizioni e niente rimpicciolimento sotto il dito', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\{\.cal-cerchio,\.cal-scelta\{transition:none;\}/);
  });

  it('la Dieta: la nota del piano consigliato ha il piano in grassetto e il tasto del calendario e\' alto 44', () => {
    expect(regola('.consiglio-nota strong')).toContain('font-weight:600');
    expect(regola('.apri-calendario')).toContain('height:44px');
  });
});
