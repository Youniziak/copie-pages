"""Retire les cookies d'une copie de page faite par outils/copie_page.js : un fichier HAR dans un zip (copie d'une
page), ou un fichier .har seul (copie de tout un site, dont les contenus sont des fichiers à côté).

Le mode « minimal » de Playwright vide les listes de cookies, mais garde les en-têtes Cookie et Set-Cookie
(vu en décembre 2026 sur la copie d'un vrai site : des cookies de mesure d'audience, de publicité et de modules
intégrés). Ce script les retire, pour que la copie ne garde aucun identifiant de visite. Le rejeu n'en a pas
besoin. Il retire aussi les réponses « 304 » (« pas changé », sans contenu) d'une adresse que la copie a déjà reçue en
entier (réponse 200) : au rejeu, la réponse vide pouvait passer avant la vraie (vu en décembre 2026 : la feuille de style
d'un lecteur de podcasts intégré à la page, demandée deux fois, n'était pas servie au rejeu). Le reste (les contenus reçus) ne change
pas.

Usage : python3 -I outils/nettoyer_copie.py <copie.har.zip ou page.har>
Ligne attendue : « copie.har.zip : N cookie(s) retiré(s), P réponse(s) 304 en double retirée(s), M demandes ». Une
deuxième fois sur la même copie : 0 et 0.
"""
import json
import os
import sys
import tempfile
import zipfile

ENTETES = ('cookie', 'set-cookie')


def sans_cookies(har):
    retires = 0
    for e in har['log']['entries']:
        for cote in ('request', 'response'):
            x = e.get(cote) or {}
            avant = len(x.get('headers', []))
            x['headers'] = [h for h in x.get('headers', []) if str(h.get('name', '')).lower() not in ENTETES]
            retires += avant - len(x['headers'])
            if x.get('cookies'):
                retires += len(x['cookies'])
                x['cookies'] = []
    return retires


def sans_304_en_double(har):
    entieres = {(e['request']['method'], e['request']['url']) for e in har['log']['entries'] if e['response'].get('status') == 200}
    avant = len(har['log']['entries'])
    har['log']['entries'] = [e for e in har['log']['entries']
                             if not (e['response'].get('status') == 304 and (e['request']['method'], e['request']['url']) in entieres)]
    return avant - len(har['log']['entries'])


def bilan(nom, retires, doubles, har):
    return f'{nom} : {retires} cookie(s) retiré(s), {doubles} réponse(s) 304 en double retirée(s), {len(har["log"]["entries"])} demandes'


def nettoyer_har(chemin):
    with open(chemin, encoding='utf-8') as f:
        har = json.load(f)
    retires, doubles = sans_cookies(har), sans_304_en_double(har)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(os.path.abspath(chemin)), suffix='.har.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(har, f, ensure_ascii=False)
    os.replace(tmp, chemin)
    print(bilan(os.path.basename(chemin), retires, doubles, har))


def nettoyer(chemin):
    if chemin.endswith('.har'):
        return nettoyer_har(chemin)
    with zipfile.ZipFile(chemin) as z:
        infos = z.infolist()
        contenus = {i.filename: z.read(i.filename) for i in infos}
    noms_har = [i.filename for i in infos if i.filename.endswith('.har')]
    if len(noms_har) != 1:
        sys.exit(f'{chemin} : il faut un seul fichier .har dans le zip, il y en a {len(noms_har)}')
    har = json.loads(contenus[noms_har[0]])
    retires, doubles = sans_cookies(har), sans_304_en_double(har)
    contenus[noms_har[0]] = json.dumps(har, ensure_ascii=False).encode('utf-8')
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(os.path.abspath(chemin)), suffix='.zip')
    os.close(fd)
    try:
        with zipfile.ZipFile(tmp, 'w') as z:
            for i in infos:
                z.writestr(i, contenus[i.filename], compress_type=i.compress_type)
        os.replace(tmp, chemin)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    print(bilan(os.path.basename(chemin), retires, doubles, har))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    nettoyer(sys.argv[1])
