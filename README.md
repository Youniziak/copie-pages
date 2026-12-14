# copie-pages

Copier une page web avec tout ce que le navigateur reçoit, la rejouer plus tard sans réseau, et la comparer à une
autre date.

Un site change. Pour montrer comment il était le jour d'un audit, ou pour comparer deux dates, une capture d'écran ne
suffit pas : il faut aussi ce que reçoit un lecteur d'écran. Cet outil garde les deux, et vérifie que sa copie se
rejoue à l'identique.

## Ce que fait l'outil

Quatre commandes, dans `outils/copie_page.js`. Chaque copie garde :

- tout ce que le navigateur a reçu, dans un fichier HAR de Playwright, sans aucun cookie ;
- la page telle que le navigateur l'a construite (`page.html`) ;
- l'arbre d'accessibilité, c'est-à-dire ce que reçoit un lecteur d'écran (`arbre.yaml`) ;
- une capture de la page entière, prise d'un coup (`ecran.png`, ou `ecran.jpg` pour un site) ;
- une photo de la page prise écran par écran, en descendant (`photo_visite.jpg`) ;
- l'adresse, l'heure, et chaque demande faite par la page (`copie.json`).

### Copier une page

`node outils/copie_page.js copier <adresse> <dossier>`

Charge la page une fois, refuse les cookies s'il y a une fenêtre des cookies, descend la page jusqu'en bas pour que
les images chargées « à l'approche » arrivent, puis prend la photo écran par écran.

Réponse attendue, une ligne : « copie de <adresse> : N demandes, code 200, cookies : refusée, copie X Ko
(copie.har.zip : N cookie(s) retiré(s), N réponse(s) 304 en double retirée(s), N demandes) ».

### Copier tout un site

`node outils/copie_page.js copier-site <liste.txt> <dossier>`

`<liste.txt>` : une ligne par page, « nom adresse ». Les lignes qui commencent par # sont sautées. Une visite par page,
l'une après l'autre, 3 secondes entre deux pages, et aucun nouvel essai si une page échoue. Les contenus communs à
plusieurs pages (styles, scripts, polices, images) ne sont gardés qu'une fois, dans `<dossier>/contenus/`.

Réponse attendue, une ligne par page : « <nom> : copie de <adresse> : N demandes, code 200, cookies : refusée
(<nom>.har : …) ; visite de … à … UTC ».

### Rejouer une copie

`node outils/copie_page.js rejouer <dossier>`

Rouvre la page sans aucun réseau : chaque demande est servie par la copie, et toute demande absente de la copie est
refusée. Refait les mêmes gestes qu'à la copie, puis compare l'arbre d'accessibilité, la capture et la photo.

Réponse attendue quand la copie est fidèle, en dernière ligne : « arbre d'accessibilité : identique ; écran (…) :
0,00 % de pixels différents, en 1 prise(s) ; demandes refusées au rejeu : 0 ; servies malgré « cb= » : 0 ; photo écran
par écran (…) : 0,00 % de pixels différents ».

Pour lire cette ligne :

- l'arbre d'accessibilité est la comparaison la plus importante : c'est ce que reçoit un lecteur d'écran ;
- la photo écran par écran est la comparaison d'images fiable. La capture d'un coup rate souvent des blocs animés,
  selon le moment : sur un vrai site animé, elle a donné de 0 à 18 % d'écart d'une fois à l'autre, alors que la photo
  écran par écran, refaite deux fois sur 76 pages, a donné 0,34 % d'écart au plus ;
- deux images de tailles différentes : la ligne dit les deux tailles, puis compare le haut commun des deux images, et
  dit dès quelle ligne de pixels elles diffèrent ;
- les demandes refusées au rejeu sont listées au-dessus de la dernière ligne. Sur un site ordinaire, ce sont surtout
  des mesures d'audience et de publicité, dont l'adresse change à chaque chargement.

### Refaire une photo depuis une copie

`node outils/copie_page.js photographier <dossier>`

Pour une copie faite sans photo de la visite, par une version plus ancienne de l'outil. Refait la photo écran par
écran depuis la copie, sans aucun réseau, fenêtre des cookies refusée : `photo.jpg`.

Réponse attendue : « photo de <adresse> : N écrans, hauteur … pixels, … ».

## Installer

Il faut Node.js 22 et Python 3.

1. `npm ci`. Résultat attendu : « added … packages ».
2. `npx playwright install chromium`. Résultat attendu : le navigateur Chromium de Playwright téléchargé.
3. `python3 -m pip install -r requirements.txt`. Résultat attendu : Pillow installé, la version notée dans le fichier.

## Vérifier l'outil

- `npm test` : les deux relectures rapides, ESLint puis les types (quelques secondes). Résultat attendu : pas de
  message d'erreur, code de sortie 0. Ce n'est pas l'essai complet, qui suit.
- `npm run essai` : l'essai sur les pages aux fautes posées (`essai/`), servies sur la machine même, sans visite d'un
  vrai site. Résultat attendu, en dernière ligne : « 29 essai(s) sur 29 comme attendu ». Durée : environ cinq minutes.
- `npm run lint` : ESLint relit le code JavaScript sans le lancer. Résultat attendu : rien.
- `npm run types` : TypeScript vérifie que les fonctions de Playwright que l'outil utilise existent, avec les bonnes
  options. Résultat attendu : rien.
- `ruff check outils` (installé par `python3 -m pip install -r requirements-dev.txt`) : relit les outils en Python.
  Résultat attendu : « All checks passed! ».

Chaque contrôle de l'essai a été vu en échec sur une version de l'outil abîmée exprès : un essai qui ne voit pas une
faute posée ne prouve rien.

Ce que l'essai ne touche pas : sur GitHub, l'essai automatique dit aussi quelles lignes de l'outil il n'a jamais fait
tourner (avec c8). Le 13 décembre 2026 : 98 % des lignes. Les autres sont une fonction qui tourne dans la page web
elle-même (l'essai la vérifie autrement : l'en-tête fixe n'est pas répété sur la photo), et le message d'aide d'une
commande mal écrite. C'est cette mesure qui a montré qu'une page en échec, dans la copie d'un site, n'était pas
essayée : elle l'est maintenant.

## Entretien automatique

- Les versions de ce dont l'outil dépend sont notées : `package.json`, `package-lock.json`, `requirements.txt`.
- Dependabot propose chaque semaine les nouvelles versions de Playwright, des outils de vérification, de Pillow et des
  actions de GitHub, 14 jours au moins après leur sortie. Une seule proposition par sorte de mise à jour (paquets npm,
  paquets Python, actions de GitHub), pour que deux propositions ne changent pas les mêmes lignes.
- L'essai complet tourne tout seul sur GitHub (`.github/workflows/essai.yml`) : à chaque changement, sur chaque
  proposition de Dependabot, et chaque lundi.
- Une proposition de Dependabot qui réussit l'essai est acceptée toute seule, puis l'essai est relancé sur la branche
  principale, avec toutes les mises à jour ensemble. Si l'essai échoue, la proposition attend, avec ce qui casse.
- Ce travail (accepter, puis relancer l'essai) est un flux réutilisable, `.github/workflows/accepter-mise-a-jour.yml`.
  Un autre dépôt peut l'appeler par
  `uses: Youniziak/copie-pages/.github/workflows/accepter-mise-a-jour.yml@v1.1.0`, en donnant au job qui l'appelle
  les droits contents, pull-requests et actions en écriture. Ses versions sont des étiquettes git (v1.0.0, v1.1.0…) :
  Dependabot, dans le dépôt qui l'appelle, propose chaque nouvelle version, qui passe par l'essai de ce dépôt. Lancé
  à la main (onglet Actions), il est à blanc par défaut : il lit la proposition sans l'accepter, puis relance l'essai
  sur la branche principale.
- Si on modifie le fichier de l'essai pendant qu'une proposition pour les actions de GitHub est ouverte, GitHub refuse
  ensuite de l'accepter toute seule (« without `workflows` permission »). Il faut alors la mettre à jour avec la
  branche principale : bouton « Update branch » sur la page de la proposition, s'il y est, ou
  `gh api -X PUT repos/<compte>/<dépôt>/pulls/<numéro>/update-branch`. L'essai repart, puis l'acceptation se fait
  toute seule (constaté le 14 décembre 2026 ; la commande de Dependabot qui refait une proposition n'avait rien fait).

## Les règles

- Copier une page, c'est visiter le site. Une page à la fois, 3 secondes entre deux pages, aucun formulaire envoyé,
  aucun nouvel essai si une page échoue.
- L'outil ne contourne rien : ni mot de passe, ni CAPTCHA, ni blocage du site.
- La fenêtre des cookies est refusée, et la copie ne garde aucun cookie.
- Une copie contient les textes et les images du site copié : ils restent à leurs auteurs. Ne publiez pas une copie
  sans leur accord.
- Une piste n'est pas un résultat. Chaque nouveauté de l'outil est d'abord essayée sur des pages aux fautes posées.

## Limites connues

- Une demande n'est rejouée que si son adresse et sa méthode sont exactement les mêmes qu'à la copie (documentation de
  Playwright, `routeFromHAR`). Une seule exception : le paramètre « cb », un nombre au hasard que la case reCAPTCHA de
  Google met dans son adresse.
- Ce qui passe par un « service worker » n'est pas rejoué : ils sont bloqués, à la copie comme au rejeu.
- Fenêtre des cookies : les boutons reconnus sont « Non merci », « No, thanks », « Tout refuser » et « Je refuse ». Une
  autre fenêtre n'est pas refusée : l'outil attend 8 secondes, puis continue, fenêtre ouverte.
- Une page qui se charge sans fin quand on descend : 60 écrans au plus pour la descendre, 80 pour la photo.
- Les pages derrière un mot de passe ne sont pas prévues.
- Taille : la copie d'un site d'environ 70 pages prend environ 180 Mo.

## Licence

Le code (scripts, workflows, pages d'essai) : EUPL 1.2, la licence publique de l'Union européenne (fichier
`LICENSE`). Qui modifie cet outil et le diffuse, ou le propose en service en ligne, doit partager ses modifications
sous la même licence. La licence ne donne aucun droit sur les noms ni les marques de l'auteur.

Les textes (les fichiers `.md`) : Creative Commons Attribution - Partage dans les mêmes conditions 4.0 International,
CC BY-SA 4.0 (fichier `LICENCE-TEXTES.txt`). Qui les reprend doit citer « Youniziak (Exylia Project), copie-pages »,
avec l'adresse du dépôt, et partager sa version sous la même licence.

L'auteur garde ses droits : il peut aussi diffuser son code et ses textes sous d'autres licences. Ce qui a déjà été
diffusé sous EUPL ou CC BY-SA le reste.

Double licence : pour utiliser cet outil d'une façon que l'EUPL ne permet pas, par exemple dans un produit fermé, une
licence commerciale peut être demandée à l'auteur (Youniziak, Exylia Project), en ouvrant un ticket dans ce dépôt.

Contributions : voir `CONTRIBUTING.md`.
