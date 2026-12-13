"""Assemble les écrans d'une page, pris l'un après l'autre en descendant (outils/copie_page.js photographier), en une
seule image JPEG.

Usage : python3 -I outils/assembler_photo.py <dossier des écrans> <photo.jpg> <qualité JPEG>
Le dossier contient 000.png, 001.png… et positions.json : {"hauteur", "positions", "largeur", "fenetre"} ; chaque écran
est posé à sa position (le défilement de la page au moment de la prise). Le dernier écran peut recouvrir l'avant-dernier.
Réponse : « photo.jpg : N écrans, largeur × hauteur ».
"""
import json
import os
import sys

from PIL import Image


def assembler(dossier, sortie, qualite):
    with open(os.path.join(dossier, 'positions.json'), encoding='utf-8') as f:
        info = json.load(f)
    positions = info['positions']
    hauteur = max(info['hauteur'], positions[-1] + info['fenetre'])
    image = Image.new('RGB', (info['largeur'], hauteur), 'white')
    for k, y in enumerate(positions):
        with Image.open(os.path.join(dossier, f'{k:03d}.png')) as ecran:
            image.paste(ecran.convert('RGB'), (0, y))
    image.save(sortie, quality=qualite)
    print(f'{os.path.basename(sortie)} : {len(positions)} écrans, {image.size[0]} × {image.size[1]}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    assembler(sys.argv[1], sys.argv[2], int(sys.argv[3]))
