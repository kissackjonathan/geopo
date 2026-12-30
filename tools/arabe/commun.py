"""Lecture du programme et des leçons du cours d'arabe.

Deux dialectes : le libanais (par défaut) et l'algérien, avec la variable d'environnement DIALECTE=algerien devant n'importe quel outil.
"""
import os
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[1]
DIALECTE = os.environ.get('DIALECTE') or 'libanais'
LANGUE = {'libanais': 'lb', 'algerien': 'arq'}[DIALECTE]  # code attendu par la voix
TEXTES = ICI / 'algerien' if DIALECTE == 'algerien' else ICI
PAGE = RACINE / 'arabe' / 'algerien' if DIALECTE == 'algerien' else RACINE / 'arabe'


def programme():
    """[{num, theme, titre, mots: [{ar, pr, fr}]}], dans l'ordre du cours."""
    episodes, theme = [], None
    for ligne in (TEXTES / 'programme.txt').read_text().splitlines():
        if ligne.startswith('## '):
            theme = ligne[3:]
        elif ligne.startswith('# ') and theme:
            episodes.append({'num': len(episodes) + 1, 'theme': theme, 'titre': ligne[2:], 'mots': []})
        elif ligne and theme:
            ar, pr, fr = ligne.split(' | ')
            episodes[-1]['mots'].append({'ar': ar, 'pr': pr, 'fr': fr})
    return episodes


def lecon(num):
    """Intro, astuce, phrases et dialogue d'un épisode.

    Une phrase : « voix > traduction > arabe|prononciation|sens ; arabe|prononciation|sens ; … ».
    Un morceau sans sens (un prénom, par exemple) n'est pas repris dans le mot à mot.
    """
    l = {'phrases': [], 'dialogue': []}
    partie = None
    for ligne in (TEXTES / 'lecons' / f'{num:02d}.txt').read_text().splitlines():
        if ligne.startswith('# '):
            partie = l[ligne[2:]]
        elif partie is None and ':' in ligne:
            cle, texte = ligne.split(': ', 1)
            l[cle] = texte
        elif ligne:
            qui, fr, bouts = ligne.split(' > ')
            bouts = [b.split('|') for b in bouts.split(' ; ')]
            partie.append({
                'qui': qui, 'ar': ' '.join(b[0] for b in bouts), 'pr': ' '.join(b[1] for b in bouts), 'fr': fr,
                'mots': [{'ar': b[0].strip('.،؟!: '), 'pr': b[1].strip('.,?!: '), 'fr': b[2]} for b in bouts if b[2]],
            })
    return l


def morceaux_astuce(texte):
    """« français {arabe|prononciation} français » -> [('fr', texte) ou ('ar', arabe, prononciation)]."""
    bouts = []
    for m in re.split(r'(\{[^}]+\})', texte):
        if m.startswith('{'):
            bouts.append(('ar', *m[1:-1].split('|')))
        elif re.search(r'\w', m):
            bouts.append(('fr', m.strip(' .,')))
    return bouts
