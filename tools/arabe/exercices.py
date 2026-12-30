"""Lexique en plus, cours de règles, lecture et écoute de l'onglet Arabe. Usage :
  exercices.py            vérifie les textes et écrit arabe/exercices.json (les sons absents n'ont pas de bouton dans l'app)
  exercices.py sons 3/12  fabrique la 3e des 12 parts des sons manquants, dans arabe/sons/ (voir voix_arabe.py)

Sources : lexique.txt, regles/NN.txt, lecture.txt, ecoute.txt. Un son porte le nom de sa voix et de son texte :
corriger une phrase suffit pour que son ancien son ne serve plus. Un mot déjà dit dans un épisode reprend le son du lexique.
"""
import hashlib
import json
import re
import subprocess
import sys

from commun import ICI, RACINE, programme
from episode import SR, arabe, ecrit, meilleure_voix
from voix_arabe import bilan, fabriquer, variantes

SONS = RACINE / 'arabe' / 'sons'
PAR_SERIE = 8  # phrases seules réunies dans un même exercice
episodes = programme()
deja = {v: f"mots/{e['num']:02d}-{i}-{k}" for e in reversed(episodes) for i, m in enumerate(e['mots']) for k, v in enumerate(variantes(m['ar']))}
voulus = {}


def son(ar, qui='K'):
    """Chemin du son, ou None s'il n'est pas encore enregistré."""
    if qui == 'K' and ar in deja:
        return deja[ar]
    nom = f'{qui}-{hashlib.sha1(ar.encode()).hexdigest()[:12]}'
    voulus[nom] = (qui, ar)
    return f'sons/{nom}' if (SONS / f'{nom}.mp3').exists() else None


def ligne(texte, qui='K'):
    ar, pr, fr = texte.split(' | ')
    return {'ar': ar, 'pr': pr, 'fr': fr, 's': son(ar, qui)}


def mot(texte):
    ar, pr, fr = texte.split(' | ')
    assert len(ar.split(' / ')) == len(pr.split(' / ')), texte
    return {'ar': ar, 'pr': pr, 'fr': fr, 's': [son(v) for v in variantes(ar)]}


def question(liste, texte):
    """Range une ligne « ? + - ! » dans la liste. La bonne réponse est toujours la première."""
    signe, reste = texte[0], texte[2:]
    if signe == '?':
        liste.append({'q': reste, 'r': [], 'e': ''})
    elif signe == '!':
        liste[-1]['e'] = reste
    else:
        assert (signe == '+') == (not liste[-1]['r']), texte
        liste[-1]['r'].append(reste)


def verifie(titre, questions):
    for q in questions:
        assert len(set(q['r'])) == 4 and q['e'], f"{titre} : {q['q']}"


def lexique():
    themes = []
    connus = {m['ar'] for e in episodes for m in e['mots']}
    for t in (ICI / 'lexique.txt').read_text().splitlines()[1:]:
        if t.startswith('## '):
            themes.append({'theme': t[3:], 'mots': []})
        elif t:
            m = mot(t)
            if m['ar'] in connus:
                print('Déjà dans le lexique :', t)
            connus.add(m['ar'])
            themes[-1]['mots'].append(m)
    return themes


def regle(chemin):
    r = {'blocs': [], 'q': []}
    for t in chemin.read_text().splitlines():
        if t.startswith(('titre: ', 'resume: ')):
            cle, r[cle] = t.split(': ', 1)
        elif t.startswith('# ') and t != '# test':
            r['blocs'].append({'h': t[2:]})
        elif t[:2] in ('? ', '+ ', '! ') or (t[:2] == '- ' and r['q']):
            question(r['q'], t)
        elif t.count(' | ') == 2:
            if 'mots' not in r['blocs'][-1]:
                r['blocs'].append({'mots': []})
            r['blocs'][-1]['mots'].append(mot(t))
        elif t and t != '# test':
            bouts = [{'ar': b[1:-1].split('|')[0], 'pr': b[1:-1].split('|')[1], 's': son(b[1:-1].split('|')[0])} if b[0] == '{' else b
                     for b in re.split(r'(\{[^}]+\})', t.removeprefix('- ')) if b]
            r['blocs'].append({'li' if t.startswith('- ') else 'p': bouts})
    assert len(r['q']) == 5, chemin
    verifie(chemin, r['q'])
    return r


def exercices(nom):
    """Les phrases seules (un seul texte, une seule question) sont réunies en séries."""
    liste, niveau = [], ''
    for t in (ICI / nom).read_text().splitlines()[1:]:
        if t.startswith('## '):
            niveau = t[3:].split('. ')[1]
        elif t.startswith('# '):
            bloc = {'lignes': [], 'q': []}
            if re.match(r'Phrase \d+$', t[2:]):
                if not liste or len(liste[-1]['blocs']) == PAR_SERIE:
                    liste.append({'niveau': niveau, 'titre': f'Série {len(liste) + 1}', 'blocs': []})
                liste[-1]['blocs'].append(bloc)
            else:
                liste.append({'niveau': niveau, 'titre': t[2:], 'blocs': [bloc]})
        elif t[:2] in ('? ', '+ ', '- ', '! '):
            question(bloc['q'], t)
        elif t:
            qui, texte = t.split(' > ') if ' > ' in t else ('L', t)
            bloc['lignes'].append({**ligne(texte, qui), 'qui': qui})
    for x in liste:
        for b in x['blocs']:
            assert b['lignes'] and b['q'], x['titre']
            verifie(x['titre'], b['q'])
    return liste


def tout():
    return {'lexique': lexique(), 'regles': [regle(f) for f in sorted((ICI / 'regles').glob('*.txt'))],
            'lecture': exercices('lecture.txt'), 'ecoute': exercices('ecoute.txt')}


def enregistre(part, parts):
    SONS.mkdir(parents=True, exist_ok=True)
    # Du plus long au plus court, puis un sur N : les parts durent à peu près le même temps.
    manquants = sorted((n for n in voulus if not (SONS / f'{n}.mp3').exists()), key=lambda n: (-len(voulus[n][1]), n))[part - 1::parts]
    fabriquer([voulus[n] for n in manquants])
    for n in manquants:
        x = arabe(meilleure_voix(*voulus[n]), voulus[n][1])
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', 'volume=6dB,alimiter=limit=.9:level=0',
                        '-b:a', '48k', SONS / f'{n}.mp3'], input=x.tobytes(), check=True)
    bilan('exercices', [voulus[n] for n in manquants])


if __name__ == '__main__':
    contenu = tout()
    if sys.argv[1:2] == ['sons']:
        enregistre(*map(int, sys.argv[2].split('/')))
    else:
        for f in SONS.glob('*.mp3'):
            if f.stem not in voulus:
                f.unlink()
        ecrit(RACINE / 'arabe' / 'exercices.json', contenu)
        faits = sum((SONS / f'{n}.mp3').exists() for n in voulus)
        print(f"{sum(len(t['mots']) for t in contenu['lexique'])} mots, {len(contenu['regles'])} cours, {len(contenu['lecture'])} lectures, "
              f"{len(contenu['ecoute'])} écoutes, {faits}/{len(voulus)} sons")
