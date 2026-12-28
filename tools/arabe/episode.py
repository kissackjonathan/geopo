"""Assemble les épisodes d'arabe et met à jour la page. Usage : episode.py 1 2 3 (sans numéro : seulement la liste des épisodes)

À lancer après voix_arabe.py. La narration en français est dite par Supertonic 3 (même modèle que le podcast).
Crée arabe/episodes/NN.mp3 et NN.json, puis arabe/cours.json et la version du cache dans sw.js.
"""
import hashlib
import json
import random
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

from commun import ICI, RACINE, lecon, morceaux_astuce, programme
from voix_arabe import CACHE, fichier, variantes

sys.path.insert(0, str(ICI.parent / 'podcast'))
SR = 44100
NARRATEUR = 9
LENT = .82
_tts = None


def propre(x, sr):
    """44,1 kHz, sans silence au début ni à la fin, volume égal."""
    if sr != SR:
        x = resample_poly(x, 147, 80) if sr == 24000 else x
    pas = SR // 100
    forts = np.where([np.abs(x[i:i + pas]).max() > .012 for i in range(0, len(x), pas)])[0]
    x = x[max(0, forts[0] - 4) * pas:(forts[-1] + 10) * pas]
    x = x * (.09 / np.sqrt(np.mean(x[np.abs(x) > .01] ** 2)))
    fondu = np.linspace(0, 1, SR // 100)
    x[:len(fondu)] *= fondu
    x[-len(fondu):] *= fondu[::-1]
    return np.clip(x, -.95, .95).astype(np.float32)


def francais(texte):
    global _tts
    f = CACHE / f"fr-{hashlib.sha1(f'{NARRATEUR}{texte}'.encode()).hexdigest()[:16]}.wav"
    if not f.exists():
        import sherpa_onnx as so
        if _tts is None:
            import importlib.util
            spec = importlib.util.spec_from_file_location('commun_podcast', ICI.parent / 'podcast' / 'commun.py')
            podcast = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(podcast)
            d = str(podcast.modele(podcast.VOIX)) + '/'
            _tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=4, supertonic=so.OfflineTtsSupertonicModelConfig(
                duration_predictor=d + 'duration_predictor.int8.onnx', text_encoder=d + 'text_encoder.int8.onnx',
                vector_estimator=d + 'vector_estimator.int8.onnx', vocoder=d + 'vocoder.int8.onnx',
                tts_json=d + 'tts.json', unicode_indexer=d + 'unicode_indexer.bin', voice_style=d + 'voice.bin'))))
        g = so.GenerationConfig()
        g.sid, g.num_steps, g.speed = NARRATEUR, 16, 1.0
        g.extra['lang'] = 'fr'
        a = _tts.generate(texte, g)
        sf.write(f, propre(np.array(a.samples, np.float32), a.sample_rate), SR)
    return sf.read(f, dtype='float32')[0]


def dit_en_francais(fr):
    """Traduction telle qu'elle est lue à voix haute."""
    fr = fr.replace('(m. / f.)', ', au masculin puis au féminin').replace(' / ', ', ').replace(' ; ', ', ou ').replace('…', ' ')
    fr = re.sub(r'\s*\(([^)]*)\)', r', \1', fr).replace(' ,', ',')
    return fr if fr[-1] in '.?!' else fr + '.'


def note(qui, ar):
    return json.loads(fichier(qui, ar).with_suffix('.json').read_text())['note']


def arabe(qui, ar, lent=False):
    source = fichier(qui, ar)
    if lent:
        cible = source.with_name(source.stem + '-lent.wav')
        if not cible.exists():
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', source, '-af', f'atempo={LENT}', cible], check=True)
        source = cible
    return propre(*sf.read(source, dtype='float32'))


class Piste:
    def __init__(self):
        self.sons, self.n, self.chapitres = [], 0, []

    @property
    def t(self):
        return round(self.n / SR, 2)

    def son(self, x):
        self.sons.append(x)
        self.n += len(x)

    def silence(self, s):
        self.son(np.zeros(int(SR * s), np.float32))

    def chapitre(self, titre):
        if self.n:
            self.silence(1)
        self.chapitres.append([self.t, titre])

    def fr(self, texte, apres=.45):
        for phrase in re.split(r'(?<=[.?!]) ', texte):
            self.son(francais(phrase))
            self.silence(apres)

    def ar(self, qui, ar, apres=.5, lent=False):
        for v in variantes(ar):
            # Mot mal dit par une voix et bien dit par l'autre : on prend l'autre.
            autre = 'K' if qui == 'L' else 'L'
            if fichier(autre, v).exists() and note(qui, v) < .7 < note(autre, v):
                qui_dit = autre
            else:
                qui_dit = qui
            x = arabe(qui_dit, v, lent)
            self.son(x)
            self.silence(.45)
        self.silence(max(0, apres - .45))


def assemble(ep):
    num, l, p = ep['num'], lecon(ep['num']), Piste()
    mots, phrases = [dict(m) for m in ep['mots']], l['phrases']
    p.chapitre('Introduction')
    p.fr(l['intro'])
    p.chapitre('Les mots')
    for m in mots:
        m['t'] = p.t
        p.fr(dit_en_francais(m['fr']), .3)
        p.ar('L', m['ar'], 1.4, lent=True)
        p.ar('K', m['ar'], 1.5)
    p.chapitre("L'astuce")
    for bout in morceaux_astuce(l['astuce']):
        p.fr(bout[1] + '.' if bout[1][-1] not in '.?!' else bout[1], .25) if bout[0] == 'fr' else p.ar('L', bout[1], .5)
    p.chapitre('Les phrases')
    p.fr("Maintenant, les phrases. Tu entends d'abord l'arabe, lentement, puis le sens, puis l'arabe à vitesse normale. À toi de répéter.")
    for f in phrases:
        f['t'] = p.t
        p.ar(f['qui'], f['ar'], .5, lent=True)
        p.fr(dit_en_francais(f['fr']), .4)
        debut = p.n
        p.ar(f['qui'], f['ar'], .45)
        p.silence((p.n - debut) / SR + .4)
    p.chapitre('Le petit test')
    p.fr("Petit test. Je dis le mot en français, tu réponds en arabe avant Layla.")
    for m in random.Random(num).sample(mots, len(mots)):
        p.fr(dit_en_francais(m['fr']), 2.6)
        p.ar('L', m['ar'], .9)
    p.chapitre('Le dialogue')
    p.fr("Pour finir, un dialogue entre Layla et Karim. Écoute d'abord sans traduction.")
    for f in l['dialogue']:
        p.ar(f['qui'], f['ar'], .5)
    p.silence(.6)
    p.fr("Encore une fois, avec la traduction.")
    for f in l['dialogue']:
        f['t'] = p.t
        p.ar(f['qui'], f['ar'], .4)
        p.fr(dit_en_francais(f['fr']), .6)
    p.fr("C'est fini pour aujourd'hui. Réécoute cet épisode demain, et essaie de placer trois de ces phrases dans ton prochain cours. À bientôt !")
    dossier = RACINE / 'arabe' / 'episodes'
    dossier.mkdir(parents=True, exist_ok=True)
    wav = CACHE / f'episode-{num:02d}.wav'
    sf.write(wav, np.concatenate(p.sons), SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '44100', '-ac', '1', '-b:a', '64k',
                    '-metadata', f"title={ep['titre']}", '-metadata', 'artist=Geopo', dossier / f'{num:02d}.mp3'], check=True)
    astuce = re.sub(r'\{([^|}]+)\|([^}]+)\}', r'\2 (\1)', l['astuce']).replace('Une astuce avant les phrases. ', '')
    ecrit(dossier / f'{num:02d}.json', {'duree': round(p.n / SR), 'chapitres': p.chapitres, 'mots': mots, 'astuce': astuce,
                                        'phrases': phrases, 'dialogue': l['dialogue']})
    print(f"Épisode {num} : {p.n / SR / 60:.1f} minutes")


def ecrit(chemin, contenu):
    chemin.write_text(json.dumps(contenu, ensure_ascii=False, separators=(',', ':')) + '\n')


def main(nums):
    episodes = programme()
    for n in nums:
        assemble(episodes[n - 1])
    for ep in episodes:
        f = RACINE / 'arabe' / 'episodes' / f"{ep['num']:02d}.json"
        if f.exists():
            ep['duree'] = json.loads(f.read_text())['duree']
    ecrit(RACINE / 'arabe' / 'cours.json', episodes)
    sw = RACINE / 'sw.js'
    sw.write_text(re.sub(r'geopo-v(\d+)', lambda m: f'geopo-v{int(m[1]) + 1}', sw.read_text(), count=1))


if __name__ == '__main__':
    main([int(n) for n in sys.argv[1:]])
