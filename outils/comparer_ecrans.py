"""Compare deux captures d'écran (PNG ou JPEG) pixel par pixel, pour outils/copie_page.js.

Un pixel compte comme différent quand l'un de ses canaux rouge, vert ou bleu change de plus de 30 (sur 255).
Usage : python3 -I outils/comparer_ecrans.py <capture de la copie> <capture du rejeu>
Réponse : une ligne JSON, {"taille": "1280×7693", "pourcent": 0.09}. Si les tailles diffèrent, la différence compte
pour 100 %, et la partie commune (le haut des deux images) est comparée à part, avec la première ligne qui diffère :
{"taille": "1280×6808 contre 1280×6815", "pourcent": 100,
 "commun": {"taille": "1280×6808", "pourcent": 1.2, "premiere_ligne": 3561}} (premiere_ligne : null si rien ne diffère).
"""
import json
import sys

from PIL import Image, ImageChops


def ecart(x, y):
    r, g, b = ImageChops.difference(x, y).split()
    masque = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > 30 else 0)
    boite = masque.getbbox()   # (gauche, haut, droite, bas) des pixels différents ; None s'il n'y en a pas
    return 100 * masque.histogram()[255] / (x.size[0] * x.size[1]), (boite[1] if boite else None)


def comparer(a, b):
    x, y = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if x.size == y.size:
        return {'taille': f'{x.size[0]}×{x.size[1]}', 'pourcent': ecart(x, y)[0]}
    w, h = min(x.size[0], y.size[0]), min(x.size[1], y.size[1])
    pourcent, ligne = ecart(x.crop((0, 0, w, h)), y.crop((0, 0, w, h)))
    return {'taille': f'{x.size[0]}×{x.size[1]} contre {y.size[0]}×{y.size[1]}', 'pourcent': 100,
            'commun': {'taille': f'{w}×{h}', 'pourcent': pourcent, 'premiere_ligne': ligne}}


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    print(json.dumps(comparer(sys.argv[1], sys.argv[2]), ensure_ascii=False))
