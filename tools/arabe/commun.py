"""Lecture du programme et des leçons du cours d'arabe libanais."""
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
RACINE = ICI.parents[1]


def programme():
    """[{num, theme, titre, mots: [{ar, pr, fr}]}], dans l'ordre du cours."""
    episodes, theme = [], None
    for ligne in (ICI / 'programme.txt').read_text().splitlines():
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

    Sous chaque phrase, la ligne « = » la découpe : « arabe|prononciation|sens ; … ».
    """
    l = {'phrases': [], 'dialogue': []}
    partie = None
    for ligne in (ICI / 'lecons' / f'{num:02d}.txt').read_text().splitlines():
        if ligne.startswith('# '):
            partie = l[ligne[2:]]
        elif partie is None and ':' in ligne:
            cle, texte = ligne.split(': ', 1)
            l[cle] = texte
        elif ligne.startswith('  = '):
            partie[-1]['mots'] = [dict(zip(('ar', 'pr', 'fr'), m.split('|'))) for m in ligne[4:].split(' ; ')]
        elif ligne:
            qui, ar, pr, fr = ligne.split(' | ')
            partie.append({'qui': qui, 'ar': ar, 'pr': pr, 'fr': fr})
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
