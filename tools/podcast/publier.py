"""Ajoute un épisode à l'app. Usage : publier.py episode.wav infos.json sources.md

infos.json : {"id": "2026-12-24", "titre": "...", "resume": "...", "chapitres": {"titre de section du script": "titre affiché"}}
Crée podcast/episodes/<id>.mp3 et <id>.json, met à jour podcast/episodes.json et la version du cache dans sw.js.
Seuls les GARDER derniers épisodes restent en ligne : GitHub Pages limite le site à 1 Go.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
GARDER = 24


def ecrit(chemin, contenu):
    chemin.write_text(json.dumps(contenu, ensure_ascii=False, indent=1) + '\n')


def lire_sources(chemin):
    """Markdown « ## Thème » puis « - ligne » -> liste affichable : texte simple et liens https."""
    groupes = []
    for ligne in Path(chemin).read_text().splitlines():
        if ligne.startswith('## '):
            groupes.append({'titre': ligne[3:], 'lignes': []})
        elif ligne.startswith('- '):
            morceaux, fin = [], 0
            for m in re.finditer(r'\[([^\]]+)\]\((https://[^)\s]+)\)', ligne):
                morceaux += [ligne[fin:m.start()], [m[1], m[2]]]
                fin = m.end()
            morceaux.append(ligne[fin:])
            morceaux[0] = morceaux[0].removeprefix('- ')
            groupes[-1]['lignes'].append([m for m in morceaux if m])
    return groupes


def main(wav, infos, sources):
    infos = json.loads(Path(infos).read_text())
    plan = json.loads(Path(wav + '.json').read_text())
    ident = infos['id']
    dossier = RACINE / 'podcast' / 'episodes'
    dossier.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11',
                    '-ar', '44100', '-ac', '1', '-b:a', '64k', '-metadata', f"title={infos['titre']}",
                    '-metadata', 'artist=Geopo', dossier / f'{ident}.mp3'], check=True)
    ecrit(dossier / f'{ident}.json', {'sections': plan['sections'], 'sources': lire_sources(sources)})
    index = RACINE / 'podcast' / 'episodes.json'
    liste = json.loads(index.read_text()) if index.exists() else []
    noms = infos.get('chapitres', {})
    liste = [e for e in liste if e['id'] != ident] + [{
        'id': ident, 'titre': infos['titre'], 'resume': infos['resume'], 'duree': plan['duree'],
        'chapitres': [[s['t'], noms.get(s['titre'], s['titre'])] for s in plan['sections']],
    }]
    liste.sort(key=lambda e: e['id'], reverse=True)
    for vieux in liste[GARDER:]:
        for ext in ('mp3', 'json'):
            (dossier / f"{vieux['id']}.{ext}").unlink(missing_ok=True)
    ecrit(index, liste[:GARDER])
    sw = RACINE / 'sw.js'
    texte = sw.read_text()
    sw.write_text(re.sub(r"geopo-v(\d+)", lambda m: f'geopo-v{int(m[1]) + 1}', texte, count=1))
    print('Épisode ajouté :', ident)


if __name__ == '__main__':
    main(*sys.argv[1:4])
