// Copie d'une page web, pour la revoir plus tard telle qu'elle était, et la comparer à une autre date. Idée de
// Youniziak (Exylia Project), décembre 2026 : « les prochaines fois, il faudra télécharger les sites […] on pourra
// comparer ». Dépôt : https://github.com/Youniziak/copie-pages
//
//   node outils/copie_page.js copier <adresse> <dossier>
//     charge la page une fois, refuse les cookies (« Non merci », ou « No, thanks » sur les pages en anglais) s'il y a
//     une fenêtre des cookies, descend la page jusqu'en bas pour que les images chargées « à l'approche » arrivent,
//     puis garde dans <dossier> :
//       copie.har.zip : tout ce que le navigateur a reçu (fichier HAR de Playwright, mode « minimal ») ; c'est la
//                       copie. Sans aucun cookie, ni réponse « 304 » vide en double : outils/nettoyer_copie.py ;
//       page.html : la page telle que le navigateur l'a construite ;
//       arbre.yaml : l'arbre d'accessibilité (ce que reçoit un lecteur d'écran) ;
//       ecran.png : la page entière, animations CSS arrêtées ;
//       photo_visite.jpg : la photo écran par écran, prise en dernier pendant la visite (voir « photographier ») ;
//                    sur les pages animées, la capture de la page entière rate des blocs, pas cette photo ;
//       copie.json : l'adresse, la date, le code HTTP, le geste fait sur les cookies, la photo (nombre d'écrans,
//                    hauteur), et chaque demande faite par la page (adresse, méthode, code).
//     Première ligne : « copie de <adresse> : N demandes, code 200, … ».
//     REFUSER_COOKIES=non : ne pas toucher à la fenêtre des cookies (pour les essais).
//
//   node outils/copie_page.js copier-site <liste.txt> <dossier>
//     <liste.txt> : une ligne par page, « nom adresse » (les lignes qui commencent par # sont sautées). Une visite par
//     page, l'une après l'autre, 3 secondes entre deux pages, sans nouvel essai si une page échoue. Chaque page a son
//     fichier <dossier>/contenus/<nom>.har ; les contenus reçus (styles, scripts, polices, images) sont des fichiers à
//     côté, nommés d'après leur empreinte : un contenu commun à plusieurs pages n'est gardé qu'une fois (et git ne le
//     garde qu'une fois d'une copie à l'autre). Pour chaque page, dans <dossier>/<nom>/ : page.html, arbre.yaml,
//     copie.json, l'écran en JPEG (ecran.jpg, qualité 70, plus léger) et la photo de la visite (photo_visite.jpg).
//
//   node outils/copie_page.js rejouer <dossier>
//     rouvre la page sans aucun réseau : chaque demande est servie par la copie, et toute demande absente de la copie
//     est refusée. Refait les mêmes gestes qu'à la copie (la fenêtre des cookies n'est refusée que si elle l'a été à la
//     copie), garde le résultat dans <dossier>/rejeu/, puis compare avec ce qui a été vu à la copie. Si l'écran diffère
//     d'au moins 0,2 %, il est repris deux fois au plus, à 2 secondes d'intervalle, et la plus petite différence est
//     gardée : la capture de la page entière peut relancer les animations du site. Une différence qui reste après trois
//     prises se regarde sur les captures. Puis, si la copie a une photo de la visite, la même photo est prise au rejeu
//     (rejeu/photo_visite.jpg, gardée seulement si elle diffère d'au moins 0,2 %) et comparée : c'est la comparaison
//     fiable sur les pages animées. Deux images de tailles différentes : le rejeu dit les deux tailles, puis compare la
//     partie commune (le haut des deux images), et dit dès quelle ligne elle diffère. Dernière ligne :
//     « arbre d'accessibilité : identique | N ligne(s) différente(s) ; écran (…) : X % de pixels différents, en N
//     prise(s) ; demandes refusées au rejeu : N ; servies malgré « cb= » : N ; photo écran par écran (…) : X % de
//     pixels différents » (ou « : pas de photo de la visite », pour une copie faite par une version plus ancienne de l'outil).
//
//   node outils/copie_page.js photographier <dossier>
//     (pour les copies faites sans photo de la visite, par une version plus ancienne de l'outil)
//     refait la photo de la page depuis la copie, sans aucun réseau, écran par écran en descendant (1,2 seconde
//     d'attente sur chaque écran), puis assemble les écrans en une seule image : <dossier>/photo.jpg. La fenêtre des
//     cookies est refusée (en français ou en anglais). Après le premier écran, les éléments fixes (en-tête, boutons
//     flottants) sont cachés, pour ne pas revenir sur chaque écran. Pourquoi : sur les pages animées, le site fait
//     apparaître ses blocs quand ils arrivent à l'écran, et les cache quand ils en sortent ; la capture de la page
//     entière d'un coup en rate alors (vu en décembre 2026 sur la copie d'un vrai site, animé par Webflow). Dernière ligne : « photo de
//     <adresse> : N écrans, … ».
//
// Limites, d'après la documentation de Playwright (routeFromHAR) : une demande est rejouée seulement si son adresse et
// sa méthode sont exactement les mêmes qu'à la copie (et, pour un envoi POST, son contenu aussi) ; ce qui passe par un
// « service worker » n'est pas rejoué : ils sont bloqués, à la copie comme au rejeu. Une seule exception, ajoutée ici :
// une demande qui ne diffère d'une demande de la copie que par le paramètre « cb » (un nombre au hasard, que la case
// reCAPTCHA de Google met dans son adresse à chaque chargement) est servie avec la réponse de la copie. Toute autre
// adresse qui change (l'heure dans l'adresse, par exemple) n'est pas rejouée : le rejeu le dit, par les demandes
// refusées et l'arbre différent.
// Essayé d'abord sur des pages aux fautes posées (essai/), par outils/essai_copie_page.sh.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

// Les types, pour la vérification par TypeScript (npm run types) : ils ne changent rien à ce que fait l'outil, mais une
// fonction de Playwright qui change ou disparaît avec une mise à jour est vue avant de casser une copie.
/** @typedef {import('playwright').Page} Page */
/** @typedef {import('playwright').BrowserContext} BrowserContext */
/** @typedef {import('playwright').PageScreenshotOptions} OptionsEcran */
/** @typedef {boolean | 'attendre'} Geste */
/** @typedef {{ adresse: string, methode: string, code: number | null, echec?: string }} Demande */
/** @typedef {{ ecrans: number, hauteur: number, caches: number }} Photo */
/** @typedef {{ adresse: string, date: string, code: number | null, cookies: string, demandes: Demande[], photo?: Photo,
 *   debut?: string, har?: string, prisesEcran?: number, serviesMalgreCb?: string[] }} Info */
/** @typedef {{ taille: string, pourcent: number,
 *   commun?: { taille: string, pourcent: number, premiere_ligne: number | null } }} Comparaison */

const FENETRE = { width: 1280, height: 900 };
const QUALITE_SITE = 70;
const QUALITE_PHOTO = 65;
const attendre = (/** @type {number} */ ms) => new Promise(r => setTimeout(r, ms));

// refuser : true (chercher le bouton de refus, 8 secondes au plus, et cliquer) ; false (ne pas toucher à la fenêtre) ;
// 'attendre' (ne pas cliquer, mais attendre 8 secondes : au rejeu d'une copie où le bouton n'a pas été trouvé, l'outil
// avait attendu 8 secondes en vain ; une fenêtre des cookies, comme celle d'Axeptio, peut s'ouvrir pendant ce temps)
/** @param {Page} p @param {Geste} [refuser] @returns {Promise<string>} */
async function refuserCookies(p, refuser = true) {
  if (refuser === 'attendre') { await attendre(8000); return "pas refusée, 8 s d'attente comme à la copie"; }
  if (!refuser) return 'pas refusée (comme à la copie)';
  const b = p.getByRole('button', { name: /non merci|no, thanks|tout refuser|je refuse/i }).first();
  try { await b.waitFor({ state: 'visible', timeout: 8000 }); await b.click(); await attendre(1200); return 'refusée'; }
  catch { return 'pas de fenêtre des cookies vue'; }
}

// descendre la page par écrans, jusqu'en bas, puis remonter : les images chargées à l'approche arrivent
/** @param {Page} p */
async function descendre(p) {
  let y = 0;
  for (let i = 0; i < 60; i++) {
    const hauteur = await p.evaluate(() => document.documentElement.scrollHeight);
    if (y >= hauteur) break;
    y += FENETRE.height - 100;
    await p.evaluate(v => window.scrollTo(0, v), y);
    await attendre(300);
  }
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await p.evaluate(() => window.scrollTo(0, 0));
  await attendre(500);
}

/** @param {Page} p @returns {Promise<string>} */
async function arbre(p) {
  try { return await p.locator('body').ariaSnapshot({ timeout: 20000 }); } catch (e) { return 'erreur : ' + (e instanceof Error ? e.message : String(e)).split('\n')[0]; }
}

/** @param {Page} p @param {Demande[]} demandes */
function suivre(p, demandes) {
  p.on('requestfinished', async r => { const s = await r.response().catch(() => null); demandes.push({ adresse: r.url(), methode: r.method(), code: s ? s.status() : null }); });
  p.on('requestfailed', r => demandes.push({ adresse: r.url(), methode: r.method(), code: null, echec: r.failure()?.errorText || '?' }));
}

// La photo écran par écran : la page descendue d'un écran à la fois, 1,2 seconde d'attente sur chaque écran (le temps
// que les blocs animés finissent d'apparaître), chaque écran pris, puis tous assemblés en une image (assembler_photo.py).
// Après le premier écran, les éléments fixes (en-tête, boutons flottants) sont cachés, pour ne pas revenir sur chaque
// écran, et ne sont pas remis : la photo se prend donc en dernier, après les autres captures de la page.
/** @param {Page} p @param {string} fichier @param {number} qualite @returns {Promise<Photo>} */
async function photoEcranParEcran(p, fichier, qualite) {
  const tuiles = fs.mkdtempSync(path.join(os.tmpdir(), 'tuiles_'));
  const hauteur = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0));
  const positions = [];
  let y = 0, caches = 0;
  for (let k = 0; k < 80; k++) {
    await p.evaluate(v => window.scrollTo(0, v), y);
    await attendre(1200);   // le temps que les blocs arrivés à l'écran finissent d'apparaître
    const reel = await p.evaluate(() => Math.round(window.scrollY));
    if (positions.length && reel <= positions[positions.length - 1]) break;   // la page ne descend plus
    fs.writeFileSync(path.join(tuiles, `${String(k).padStart(3, '0')}.png`), await p.screenshot({ type: 'png' }));
    positions.push(reel);
    if (k === 0) {
      // après le premier écran, cacher les éléments fixes (en-tête, boutons flottants), sans changer la mise en page
      caches = await p.evaluate(() => {
        let n = 0;
        for (const el of document.querySelectorAll('body *')) {
          const s = getComputedStyle(el).position;
          if (s === 'fixed' || s === 'sticky') { (/** @type {HTMLElement} */ (el)).style.setProperty('visibility', 'hidden', 'important'); n++; }
        }
        return n;
      });
    }
    if (reel + FENETRE.height >= hauteur) break;
    y = reel + FENETRE.height;
  }
  fs.writeFileSync(path.join(tuiles, 'positions.json'), JSON.stringify({ hauteur, positions, largeur: FENETRE.width, fenetre: FENETRE.height }));
  execFileSync('python3', ['-I', path.join(__dirname, 'assembler_photo.py'), tuiles, fichier, String(qualite)]);
  fs.rmSync(tuiles, { recursive: true, force: true });
  return { ecrans: positions.length, hauteur, caches };
}

// les mêmes gestes à la copie et au rejeu ; garde la page, l'arbre et l'écran dans <dossier>
// ecran : { type: 'png' } (ecran.png) ou { type: 'jpeg', quality: 70 } (ecran.jpg)
/** @param {Page} p @param {string} adresse @param {string} dossier @param {Demande[]} demandes @param {OptionsEcran} [ecran]
 *  @param {Geste} [refuser] @returns {Promise<Info>} */
async function parcourir(p, adresse, dossier, demandes, ecran = { type: 'png' }, refuser = true) {
  const reponse = await p.goto(adresse, { waitUntil: 'load', timeout: 60000 });
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  const cookies = await refuserCookies(p, refuser);
  await descendre(p);
  fs.writeFileSync(path.join(dossier, 'page.html'), await p.content());
  fs.writeFileSync(path.join(dossier, 'arbre.yaml'), await arbre(p));
  fs.writeFileSync(path.join(dossier, ecran.type === 'jpeg' ? 'ecran.jpg' : 'ecran.png'), await p.screenshot({ fullPage: true, animations: 'disabled', ...ecran }));
  return { adresse, date: new Date().toISOString(), code: reponse ? reponse.status() : null, cookies, demandes };
}

const refuserALaCopie = () => process.env.REFUSER_COOKIES !== 'non';

/** @param {string} adresse @param {string} dossier */
async function copier(adresse, dossier) {
  fs.mkdirSync(dossier, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'fr-FR', viewport: FENETRE, serviceWorkers: 'block',
    recordHar: { path: path.join(dossier, 'copie.har.zip'), mode: 'minimal' } });
  const p = await ctx.newPage();
  /** @type {Demande[]} */
  const demandes = [];
  suivre(p, demandes);
  const info = await parcourir(p, adresse, dossier, demandes, { type: 'png' }, refuserALaCopie());
  info.photo = await photoEcranParEcran(p, path.join(dossier, 'photo_visite.jpg'), QUALITE_PHOTO);   // en dernier
  info.date = new Date().toISOString();   // la fin de la visite
  await ctx.close(); await b.close();   // le fichier HAR est écrit à la fermeture
  fs.writeFileSync(path.join(dossier, 'copie.json'), JSON.stringify(info, null, 1));
  const nettoyage = execFileSync('python3', ['-I', path.join(__dirname, 'nettoyer_copie.py'), path.join(dossier, 'copie.har.zip')], { encoding: 'utf8' }).trim();
  const har = fs.statSync(path.join(dossier, 'copie.har.zip')).size;
  console.log(`copie de ${adresse} : ${demandes.length} demandes, code ${info.code}, cookies : ${info.cookies}, copie ${Math.round(har / 1024)} Ko (${nettoyage})`);
}

/** @param {string} liste @param {string} dossier */
async function copierSite(liste, dossier) {
  const pages = fs.readFileSync(liste, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/));
  const contenus = path.join(dossier, 'contenus');
  fs.mkdirSync(contenus, { recursive: true });
  const b = await chromium.launch();
  for (let k = 0; k < pages.length; k++) {
    const [nom, adresse] = pages[k];
    if (k) await attendre(3000);
    const sortie = path.join(dossier, nom), har = path.join(contenus, nom + '.har');
    fs.mkdirSync(sortie, { recursive: true });
    const debut = new Date().toISOString();
    try {
      const ctx = await b.newContext({ locale: 'fr-FR', viewport: FENETRE, serviceWorkers: 'block',
        recordHar: { path: har, content: 'attach', mode: 'minimal' } });
      const p = await ctx.newPage();
      /** @type {Demande[]} */
      const demandes = [];
      suivre(p, demandes);
      const info = await parcourir(p, adresse, sortie, demandes, { type: 'jpeg', quality: QUALITE_SITE }, refuserALaCopie());
      info.photo = await photoEcranParEcran(p, path.join(sortie, 'photo_visite.jpg'), QUALITE_PHOTO);   // en dernier
      info.date = new Date().toISOString();   // la fin de la visite
      await ctx.close();   // le fichier .har et les contenus sont écrits à la fermeture
      info.debut = debut;
      info.har = path.relative(sortie, har);
      fs.writeFileSync(path.join(sortie, 'copie.json'), JSON.stringify(info, null, 1));
      const nettoyage = execFileSync('python3', ['-I', path.join(__dirname, 'nettoyer_copie.py'), har], { encoding: 'utf8' }).trim();
      console.log(`${nom} : copie de ${adresse} : ${demandes.length} demandes, code ${info.code}, cookies : ${info.cookies} (${nettoyage}) ; visite de ${debut.slice(11, 19)} à ${info.date.slice(11, 19)} UTC`);
    } catch (e) {
      console.log(`${nom} : échec de la copie de ${adresse} (${(e instanceof Error ? e.message : String(e)).split('\n')[0]}) ; pas de nouvel essai`);
    }
  }
  await b.close();
}

/** @param {string} a @param {string} b @returns {Comparaison} */
function comparerEcrans(a, b) {
  return JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'comparer_ecrans.py'), a, b], { encoding: 'utf8' }));
}

// la copie d'une page : copie.har.zip ; la copie d'un site : le .har nommé dans copie.json, et ses contenus à côté
/** @param {string} dossier @param {{ har?: string }} copie */
const harDe = (dossier, copie) => copie.har ? path.resolve(dossier, copie.har) : path.join(dossier, 'copie.har.zip');

const sansCb = (/** @type {string} */ adresse) => { try { const u = new URL(adresse); u.searchParams.delete('cb'); return u.toString(); } catch { return adresse; } };

// Sert la page depuis la copie, sans réseau. Une demande absente de la copie est refusée, sauf si elle ne diffère d'une
// demande de la copie que par le paramètre « cb » : elle reçoit alors la réponse de la copie (servies : leurs adresses).
// Rend une fonction qui efface les fichiers temporaires (une copie .zip est d'abord ouverte dans un dossier temporaire).
/** @param {BrowserContext} ctx @param {string} har @param {string[]} servies @returns {Promise<() => void>} */
async function routerCopie(ctx, har, servies) {
  let dossierHar = path.dirname(har), fichierHar = har, temporaire = null;
  if (har.endsWith('.zip')) {
    temporaire = fs.mkdtempSync(path.join(os.tmpdir(), 'copie_'));
    execFileSync('python3', ['-I', '-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', har, temporaire]);
    dossierHar = temporaire;
    fichierHar = path.join(temporaire, /** @type {string} */ (fs.readdirSync(temporaire).find(n => n.endsWith('.har'))));
  }
  const entrees = JSON.parse(fs.readFileSync(fichierHar, 'utf8')).log.entries;
  const parAdresse = new Map();
  for (const e of entrees) {
    if (e.response.status === 304) continue;
    const cle = e.request.method + ' ' + sansCb(e.request.url);
    if (!parAdresse.has(cle)) parAdresse.set(cle, e);
  }
  const ENLEVES = new Set(['content-length', 'content-encoding', 'transfer-encoding']);
  // enregistrée d'abord : elle ne sert qu'aux demandes que la copie n'a pas (routeFromHAR, enregistrée après, passe avant)
  await ctx.route('**/*', async route => {
    const r = route.request();
    let u = null;
    try { u = new URL(r.url()); } catch { /* adresse illisible : pas servie, refusée plus bas */ }
    const e = u && u.searchParams.has('cb') ? parAdresse.get(r.method() + ' ' + sansCb(r.url())) : null;
    if (!e) return route.abort();
    const c = e.response.content || {};
    const corps = c._file ? fs.readFileSync(path.join(dossierHar, c._file)) : Buffer.from(c.text || '', c.encoding === 'base64' ? 'base64' : 'utf8');
    /** @type {Record<string, string>} */
    const entetes = {};
    for (const h of e.response.headers || []) if (!ENLEVES.has(h.name.toLowerCase())) entetes[h.name] = h.value;
    servies.push(r.url());
    return route.fulfill({ status: e.response.status, headers: entetes, body: corps });
  });
  await ctx.routeFromHAR(har, { notFound: 'fallback' });
  return () => { if (temporaire) fs.rmSync(temporaire, { recursive: true, force: true }); };
}

/** @param {string} dossier */
async function rejouer(dossier) {
  const copie = JSON.parse(fs.readFileSync(path.join(dossier, 'copie.json'), 'utf8'));
  const sortie = path.join(dossier, 'rejeu');
  fs.mkdirSync(sortie, { recursive: true });
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'fr-FR', viewport: FENETRE, serviceWorkers: 'block' });
  /** @type {string[]} */
  const servies = [];
  const effacer = await routerCopie(ctx, harDe(dossier, copie), servies);
  // l'écran du rejeu, dans le même format que celui de la copie, pour comparer à l'identique
  const reference = fs.existsSync(path.join(dossier, 'ecran.jpg')) ? 'ecran.jpg' : 'ecran.png';
  /** @type {OptionsEcran} */
  const ecran = reference === 'ecran.jpg' ? { type: 'jpeg', quality: QUALITE_SITE } : { type: 'png' };
  const p = await ctx.newPage();
  /** @type {Demande[]} */
  const demandes = [];
  suivre(p, demandes);
  // les mêmes gestes qu'à la copie : la fenêtre des cookies n'est refusée que si elle l'a été à la copie ; si l'outil
  // avait cherché le bouton en vain, il avait attendu 8 secondes : le rejeu attend de même
  /** @type {Geste} */
  const geste = copie.cookies === 'refusée' ? true : (copie.cookies === 'pas de fenêtre des cookies vue' ? 'attendre' : false);
  const info = await parcourir(p, copie.adresse, sortie, demandes, ecran, geste);
  let e = comparerEcrans(path.join(dossier, reference), path.join(sortie, reference)), prises = 1;
  while (e.pourcent >= 0.2 && prises < 3) {
    await attendre(2000);
    const autre = path.join(sortie, 'autre_' + reference);
    fs.writeFileSync(autre, await p.screenshot({ fullPage: true, animations: 'disabled', ...ecran }));
    const e2 = comparerEcrans(path.join(dossier, reference), autre);
    prises++;
    if (e2.pourcent < e.pourcent) { fs.renameSync(autre, path.join(sortie, reference)); e = e2; } else fs.rmSync(autre);
  }
  info.prisesEcran = prises;
  // la photo écran par écran, comme pendant la visite, si la copie en a une (les copies faites par une
  // version plus ancienne de l'outil n'en ont pas) ; en dernier, parce qu'elle cache les éléments fixes
  const photoVisite = path.join(dossier, 'photo_visite.jpg'), photoRejeu = path.join(sortie, 'photo_visite.jpg');
  /** @type {Comparaison | null} */
  let ph = null;
  if (fs.existsSync(photoVisite)) {
    info.photo = await photoEcranParEcran(p, photoRejeu, QUALITE_PHOTO);
    ph = comparerEcrans(photoVisite, photoRejeu);
  }
  info.serviesMalgreCb = servies;
  await ctx.close(); await b.close();
  effacer();
  if (ph && ph.pourcent < 0.2) fs.rmSync(photoRejeu);   // la photo du rejeu n'est gardée que si elle diffère d'au moins 0,2 %
  fs.writeFileSync(path.join(sortie, 'rejeu.json'), JSON.stringify(info, null, 1));
  const refusees = demandes.filter(d => d.echec);
  for (const d of refusees) console.log(`  demande refusée au rejeu (absente de la copie) : ${d.methode} ${d.adresse}`);
  for (const a of servies) console.log(`  demande servie malgré « cb= » : ${a}`);
  const avant = fs.readFileSync(path.join(dossier, 'arbre.yaml'), 'utf8').split('\n');
  const apres = fs.readFileSync(path.join(sortie, 'arbre.yaml'), 'utf8').split('\n');
  let lignes = 0;
  for (let i = 0; i < Math.max(avant.length, apres.length); i++) {
    if (avant[i] !== apres[i]) { lignes++; if (lignes <= 10) console.log(`  arbre, ligne ${i + 1} :\n    copie : ${avant[i] ?? '(rien)'}\n    rejeu : ${apres[i] ?? '(rien)'}`); }
  }
  if (reference === 'ecran.png') {
    // copie d'une page : l'écran du rejeu, une fois comparé, est gardé en JPEG (plus léger ; le rejeu se refait quand on veut)
    execFileSync('python3', ['-I', '-c', "import os, sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=80); os.remove(sys.argv[1])",
      path.join(sortie, 'ecran.png'), path.join(sortie, 'ecran.jpg')]);
  } else if (e.pourcent < 0.2) {
    fs.rmSync(path.join(sortie, 'ecran.jpg'));   // copie d'un site : l'écran du rejeu n'est gardé que s'il diffère d'au moins 0,2 %
  }
  console.log(`arbre d'accessibilité : ${lignes ? lignes + ' ligne(s) différente(s)' : 'identique'} ; écran ${ecart(e)}, en ${prises} prise(s) ; demandes refusées au rejeu : ${refusees.length} ; servies malgré « cb= » : ${servies.length} ; photo écran par écran ${ph ? ecart(ph) : ': pas de photo de la visite'}`);
}

// une comparaison de comparer_ecrans.py, en mots : « (taille) : X % de pixels différents » ; si les tailles diffèrent,
// « (taille contre taille) : tailles différentes ; partie commune (taille) : X % de pixels différents, dès la ligne N »
/** @param {Comparaison} e */
function ecart(e) {
  const pc = (/** @type {number} */ v) => v.toFixed(2).replace('.', ',');
  if (!e.commun) return `(${e.taille}) : ${pc(e.pourcent)} % de pixels différents`;
  return `(${e.taille}) : tailles différentes ; partie commune (${e.commun.taille}) : ${pc(e.commun.pourcent)} % de pixels différents`
    + (e.commun.premiere_ligne === null ? '' : `, dès la ligne ${e.commun.premiere_ligne}`);
}

/** @param {string} dossier */
async function photographier(dossier) {
  const copie = JSON.parse(fs.readFileSync(path.join(dossier, 'copie.json'), 'utf8'));
  const b = await chromium.launch();
  const ctx = await b.newContext({ locale: 'fr-FR', viewport: FENETRE, serviceWorkers: 'block' });
  /** @type {string[]} */
  const servies = [];
  const effacer = await routerCopie(ctx, harDe(dossier, copie), servies);
  const p = await ctx.newPage();
  /** @type {Demande[]} */
  const demandes = [];
  suivre(p, demandes);
  await p.goto(copie.adresse, { waitUntil: 'load', timeout: 60000 });
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  const cookies = await refuserCookies(p, true);
  await descendre(p);
  const ph = await photoEcranParEcran(p, path.join(dossier, 'photo.jpg'), QUALITE_PHOTO);
  await ctx.close(); await b.close();
  effacer();
  const refusees = demandes.filter(d => d.echec).length;
  console.log(`photo de ${copie.adresse} : ${ph.ecrans} écrans, hauteur ${ph.hauteur} pixels, ${ph.caches} élément(s) fixe(s) caché(s) après le premier écran, cookies : ${cookies} ; demandes refusées : ${refusees} ; servies malgré « cb= » : ${servies.length}`);
}

(async () => {
  const [mode, a, b] = process.argv.slice(2);
  if (mode === 'copier' && a && b) await copier(a, b);
  else if (mode === 'copier-site' && a && b) await copierSite(a, b);
  else if (mode === 'rejouer' && a) await rejouer(a);
  else if (mode === 'photographier' && a) await photographier(a);
  else { console.error('usage : node outils/copie_page.js copier <adresse> <dossier> | copier-site <liste.txt> <dossier> | rejouer <dossier> | photographier <dossier>'); process.exit(2); }
})().catch(e => { console.error(e); process.exit(1); });
