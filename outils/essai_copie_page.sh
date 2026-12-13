#!/usr/bin/env bash
# Essai de outils/copie_page.js sur des pages aux fautes posées, servies ici (essai/), sans réseau
# extérieur et sans aucune visite d'un vrai site.
#   - le témoin : tout ce que la page demande a une adresse fixe ; la copie doit se rejouer à l'identique ;
#   - l'adresse qui change : le script de la page demande ses données à une adresse qui change à chaque chargement ;
#     le rejeu doit le dire (1 demande refusée, l'arbre d'accessibilité différent), et le grand bloc bleu que ces
#     données font paraître manque : l'écran diffère de plus de 0,2 %, il est repris trois fois, la différence reste.
#   - l'adresse avec « cb= » : un nombre au hasard dans le paramètre « cb », comme la case reCAPTCHA ; le rejeu doit
#     servir la réponse de la copie (1 demande servie malgré « cb= », rien de refusé, l'arbre identique) ;
#   - la fenêtre des cookies en anglais : l'outil doit la refuser (« No, thanks ») ; et, copiée sans la refuser
#     (REFUSER_COOKIES=non), le rejeu ne doit pas la refuser non plus : les mêmes gestes qu'à la copie ;
#   - la fenêtre des cookies qui s'ouvre tard, aux boutons que l'outil ne cherche pas : la copie attend 8 secondes en
#     vain et voit la fenêtre ouverte ; le rejeu doit attendre de même (l'arbre identique) ;
#   - le bloc animé et l'en-tête fixe : la photo écran par écran doit montrer le bloc, que la capture de la page entière
#     rate, sans répéter l'en-tête fixe sur chaque écran ; prise pendant la visite (photo_visite.jpg), puis au rejeu, où
#     elle doit être identique (0,00 %) ; pour l'adresse qui change, la photo du rejeu doit dire que le bloc manque
#     (tailles différentes) ; une copie sans photo de la visite (faite par une version plus ancienne de l'outil) : le rejeu le dit ;
#   - deux images de tailles différentes : le rejeu dit de combien, et dès quelle ligne la partie commune diffère ;
#   - une page qui ne répond pas, dans la copie d'un site : l'échec est dit, sans nouvel essai, et la suite est copiée ;
#   - les réponses « 304 » vides en double : outils/nettoyer_copie.py doit les retirer, sur un fichier .har fabriqué.
# Les pages sont copiées pendant que le petit serveur tourne, une à une (« copier ») et ensemble, comme un site
# (« copier-site ») ; puis le serveur est arrêté, et les copies sont rejouées : le rejeu ne peut compter que sur la copie.
# Dernière ligne attendue : « 29 essai(s) sur 29 comme attendu ». Durée : environ cinq minutes.
set -u
ici="$(cd "$(dirname "$0")/.." && pwd)"
outil="${OUTIL:-$ici/outils/copie_page.js}"   # OUTIL : une copie sabotée, pour voir que les essais échouent
nettoyeur="${NETTOYEUR:-$ici/outils/nettoyer_copie.py}"   # NETTOYEUR : de même, pour le nettoyage des copies
tmp="$(mktemp -d)"
port="$(python3 -I -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()')"
# le petit serveur pose un cookie sur chaque réponse (faute posée : la copie ne doit garder aucun cookie)
python3 -I - "$port" "$ici/essai" > "$tmp/serveur.log" 2>&1 <<'PY' &
import functools, http.server, sys
class AvecCookie(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Set-Cookie', 'essai_visite=identifiant-a-ne-pas-garder; Path=/')
        super().end_headers()
http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1])), functools.partial(AvecCookie, directory=sys.argv[2])).serve_forever()
PY
serveur=$!
trap 'kill "$serveur" 2>/dev/null; rm -rf "$tmp"' EXIT
# attendre que le serveur réponde (10 secondes au plus), sans passer par le proxy de la machine
python3 -I - "$port" <<'PY'
import sys, time, urllib.request
ouvreur = urllib.request.build_opener(urllib.request.ProxyHandler({}))
for i in range(50):
    try:
        ouvreur.open(f'http://127.0.0.1:{sys.argv[1]}/temoin.html', timeout=1); break
    except Exception:
        time.sleep(0.2)
PY

node "$outil" copier "http://127.0.0.1:$port/temoin.html" "$tmp/temoin"
node "$outil" copier "http://127.0.0.1:$port/adresse_changeante.html" "$tmp/adresse_changeante"
node "$outil" copier "http://127.0.0.1:$port/cb_change.html" "$tmp/cb_change"
node "$outil" copier "http://127.0.0.1:$port/bandeau_anglais.html" "$tmp/bandeau"
REFUSER_COOKIES=non node "$outil" copier "http://127.0.0.1:$port/bandeau_anglais.html" "$tmp/bandeau_garde"
node "$outil" copier "http://127.0.0.1:$port/animee.html" "$tmp/animee"
node "$outil" copier "http://127.0.0.1:$port/fenetre_lente.html" "$tmp/fenetre_lente"
printf 'temoin http://127.0.0.1:%s/temoin.html\n# une ligne qui commence par # est sautée\npanne http://127.0.0.1:1/ne_repond_pas.html\nadresse_changeante http://127.0.0.1:%s/adresse_changeante.html\ncb_change http://127.0.0.1:%s/cb_change.html\n' "$port" "$port" "$port" > "$tmp/liste.txt"
node "$outil" copier-site "$tmp/liste.txt" "$tmp/site" 2>&1 | tee "$tmp/site_sortie.txt"
kill "$serveur"; wait "$serveur" 2>/dev/null
echo "(serveur arrêté : le rejeu ne compte que sur la copie)"

bons=0; total=0
derniere_ligne=""   # la dernière ligne du dernier rejeu, pour les contrôles qui la regardent de plus près
essai() {  # essai <nom> <dossier> <motif attendu dans la dernière ligne>…
  total=$((total + 1))
  sortie="$(node "$outil" rejouer "$2" 2>&1)"
  derniere="$(printf '%s\n' "$sortie" | tail -n 1)"; derniere_ligne="$derniere"
  local nom="$1" ok=1; shift 2
  for motif in "$@"; do [[ "$derniere" == *"$motif"* ]] || ok=0; done
  if [ "$ok" = 1 ]; then bons=$((bons + 1)); echo "  ok  $nom : $derniere"
  else echo "  ⚠  $nom : « $derniere » ; attendu : $*"; printf '%s\n' "$sortie" | sed 's/^/      /'; fi
}
descendue() {  # descendue <copie.json> : le texte que le témoin charge seulement quand on descend la page est dans la copie
  python3 -I -c "import json, sys; d = json.load(open(sys.argv[1])); sys.exit(0 if any(x['adresse'].endswith('/bas.json') and x.get('code') == 200 for x in d['demandes']) else 1)" "$1"
}
cookies() {  # cookies <copie.har.zip ou .har>… : le nombre de cookies gardés
  python3 -I -c "
import json, sys, zipfile
n = 0
for f in sys.argv[1:]:
    if f.endswith('.zip'):
        z = zipfile.ZipFile(f); har = json.loads(z.read([x for x in z.namelist() if x.endswith('.har')][0]))
    else:
        har = json.load(open(f))
    E = har['log']['entries']
    n += sum(1 for e in E for c in ('request', 'response') for h in e[c].get('headers', []) if h['name'].lower() in ('cookie', 'set-cookie'))
    n += sum(len(e[c].get('cookies', [])) for e in E for c in ('request', 'response'))
print(n)" "$@"
}
verifie() {  # verifie <description> <commande>… : un essai qui réussit si la commande réussit
  total=$((total + 1)); local quoi="$1"; shift
  if "$@"; then bons=$((bons + 1)); echo "  ok  $quoi"; else echo "  ⚠  $quoi : non"; fi
}
contient() {  # contient <texte> <expression régulière de Python> : le texte contient-il l'expression ?
  python3 -I -c "import re, sys; sys.exit(0 if re.search(sys.argv[2], sys.argv[1]) else 1)" "$1" "$2"
}
PHOTO_IDENTIQUE='photo écran par écran \(\d+×\d+\) : 0,00 % de pixels différents'
geste() {  # geste <copie.json> : ce que la copie a fait de la fenêtre des cookies
  python3 -I -c "import json, sys; print(json.load(open(sys.argv[1]))['cookies'])" "$1"
}
pixels() {  # pixels <image> <bleu|rouge> [ligne de départ] : le nombre de pixels de cette couleur, à partir de cette ligne
  python3 -I -c "
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
im = im.crop((0, int(sys.argv[3]), im.size[0], im.size[1]))
if sys.argv[2] == 'bleu':
    ok = lambda r, g, b: abs(r - 3) < 30 and abs(g - 116) < 30 and abs(b - 204) < 30
else:
    ok = lambda r, g, b: r > 180 and g < 80 and b < 80
print(sum(1 for p in im.getdata() if ok(*p)))" "$1" "$2" "${3:-0}"
}
# une page à la fois. (L'image chargée « à l'approche » ne prouve pas que la page a été descendue : la capture de la page
# entière la fait déjà venir ; d'où le texte chargé par le défilement.)
verifie "le texte chargé en descendant le témoin est dans la copie" descendue "$tmp/temoin/copie.json"
verifie "aucun cookie dans la copie du témoin, alors que le serveur en pose un sur chaque réponse" test "$(cookies "$tmp/temoin/copie.har.zip")" = 0
essai "témoin" "$tmp/temoin" "arbre d'accessibilité : identique" " : 0,00 % de pixels différents, en 1 prise(s)" "demandes refusées au rejeu : 0"
verifie "témoin : la photo du rejeu est celle de la visite" contient "$derniere_ligne" "$PHOTO_IDENTIQUE"
essai "adresse qui change (faute posée)" "$tmp/adresse_changeante" "arbre d'accessibilité : 1 ligne(s) différente(s)" "en 3 prise(s)" "demandes refusées au rejeu : 1"
verifie "adresse qui change : l'écran dit de combien les tailles diffèrent, et dès quelle ligne" contient "$derniere_ligne" 'écran \(\d+×\d+ contre \d+×\d+\) : tailles différentes ; partie commune \(\d+×\d+\) : [\d,]+ % de pixels différents, dès la ligne \d+, en 3 prise'
verifie "adresse qui change : la photo du rejeu montre que le bloc manque" contient "$derniere_ligne" 'photo écran par écran \(\d+×\d+ contre \d+×\d+\) : tailles différentes'
# une copie faite sans photo de la visite (par une version plus ancienne de l'outil)
cp -r "$tmp/temoin" "$tmp/temoin_sans_photo"; rm -f "$tmp/temoin_sans_photo/photo_visite.jpg"
essai "copie sans photo de la visite : le rejeu le dit" "$tmp/temoin_sans_photo" "arbre d'accessibilité : identique" "photo écran par écran : pas de photo de la visite"
# comme un site : un .har par page, les contenus communs gardés une seule fois
# une page qui ne répond pas (le port 1 de la machine n'est pas servi) : l'échec dit une fois, la page suivante copiée
verifie "site : la page qui ne répond pas est dite, une seule fois, et la page suivante est copiée" test "$(grep -c '^panne : échec de la copie de ' "$tmp/site_sortie.txt")-$(test -f "$tmp/site/adresse_changeante/copie.json" && echo copiee)" = "1-copiee"
verifie "site : la feuille de style commune aux deux pages n'est gardée qu'une fois" test "$(ls "$tmp/site/contenus/"*.css 2>/dev/null | wc -l)" = 1
verifie "site : le texte chargé en descendant le témoin est dans la copie" descendue "$tmp/site/temoin/copie.json"
verifie "site : aucun cookie dans les deux copies" test "$(cookies "$tmp/site/contenus/temoin.har" "$tmp/site/contenus/adresse_changeante.har")" = 0
essai "site : témoin" "$tmp/site/temoin" "arbre d'accessibilité : identique" " : 0,00 % de pixels différents, en 1 prise(s)" "demandes refusées au rejeu : 0"
essai "site : adresse qui change (faute posée)" "$tmp/site/adresse_changeante" "arbre d'accessibilité : 1 ligne(s) différente(s)" "en 3 prise(s)" "demandes refusées au rejeu : 1"
# l'adresse avec « cb= » : servie quand même, une page seule et comme un site
essai "adresse avec « cb= »" "$tmp/cb_change" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0" "servies malgré « cb= » : 1"
essai "site : adresse avec « cb= »" "$tmp/site/cb_change" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0" "servies malgré « cb= » : 1"
# la fenêtre des cookies en anglais
verifie "fenêtre des cookies en anglais : refusée à la copie (« No, thanks »)" test "$(geste "$tmp/bandeau/copie.json")" = "refusée"
essai "fenêtre des cookies en anglais, refusée" "$tmp/bandeau" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0"
verifie "fenêtre des cookies gardée à la copie (REFUSER_COOKIES=non)" test "$(geste "$tmp/bandeau_garde/copie.json")" = "pas refusée (comme à la copie)"
essai "fenêtre gardée à la copie : gardée aussi au rejeu" "$tmp/bandeau_garde" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0"
# la fenêtre des cookies qui s'ouvre tard : bouton pas trouvé, 8 secondes d'attente, à la copie comme au rejeu
verifie "fenêtre qui s'ouvre tard : bouton de refus pas trouvé à la copie" test "$(geste "$tmp/fenetre_lente/copie.json")" = "pas de fenêtre des cookies vue"
essai "fenêtre qui s'ouvre tard : le rejeu attend comme la copie" "$tmp/fenetre_lente" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0"
# la photo écran par écran : prise pendant la visite, puis au rejeu, puis refaite depuis la copie
verifie "la photo prise pendant la visite montre le bloc animé ($(pixels "$tmp/animee/photo_visite.jpg" bleu) pixels bleus)" test "$(pixels "$tmp/animee/photo_visite.jpg" bleu)" -gt 200000
essai "page animée : rejouée" "$tmp/animee" "arbre d'accessibilité : identique" "demandes refusées au rejeu : 0"
verifie "page animée : la photo du rejeu est celle de la visite" contient "$derniere_ligne" "$PHOTO_IDENTIQUE"
node "$outil" photographier "$tmp/animee" > "$tmp/photo_sortie.txt" 2>&1
bleu_photo="$(pixels "$tmp/animee/photo.jpg" bleu)"; bleu_capture="$(pixels "$tmp/animee/ecran.png" bleu)"
rouge_apres="$(pixels "$tmp/animee/photo.jpg" rouge 80)"
verifie "la capture de la page entière rate le bloc animé (témoin du défaut : $bleu_capture pixels bleus)" test "$bleu_capture" -lt 50000
verifie "la photo écran par écran montre le bloc animé ($bleu_photo pixels bleus)" test "$bleu_photo" -gt 200000
verifie "l'en-tête fixe n'est pas répété sur les écrans suivants ($rouge_apres pixels rouges sous le haut de la page)" test "$rouge_apres" = 0
# les réponses « 304 » vides en double, sur un fichier .har fabriqué : a.css reçue en entier puis « 304 » ; b.css « 304 » seule
python3 -I -c "
import json, sys
e = lambda u, s, f=None: {'request': {'method': 'GET', 'url': u, 'headers': []}, 'response': {'status': s, 'headers': [], 'content': ({'_file': f} if f else {})}}
json.dump({'log': {'entries': [e('http://x/a.css', 200, 'a.css'), e('http://x/a.css', 304), e('http://x/b.css', 304)]}}, open(sys.argv[1], 'w'))" "$tmp/fabrique.har"
sortie_304="$(python3 -I "$nettoyeur" "$tmp/fabrique.har")"
reste_304="$(python3 -I -c "import json, sys; print(' '.join(f\"{x['request']['url'].split('/')[-1]}:{x['response']['status']}\" for x in json.load(open(sys.argv[1]))['log']['entries']))" "$tmp/fabrique.har")"
verifie "réponses « 304 » : la vide en double retirée, la seule gardée ($sortie_304 ; reste : $reste_304)" test "$reste_304" = "a.css:200 b.css:304"
echo "$bons essai(s) sur $total comme attendu"
[ "$bons" -eq "$total" ]
