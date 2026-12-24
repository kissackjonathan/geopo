"""Script -> audio. Usage : audio.py script.txt episode.wav

Écrit aussi episode.wav.json (sections et répliques minutées), lu par verifier.py et publier.py.
Chaque morceau est gardé en cache : relancer après une coupure ou une retouche ne refait que ce qui manque.
Compter environ 12 minutes de calcul pour 35 minutes d'audio sur 4 cœurs.
"""
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import soundfile as sf

from commun import CACHE, LOCUTEURS, VOIX, a_dire, cle, lire_script, modele, morceaux

SR = 44100
_tts = None


def _moteur():
    global _tts
    if _tts is None:
        import sherpa_onnx as so
        d = str(modele(VOIX)) + '/'
        supertonic = so.OfflineTtsSupertonicModelConfig(
            duration_predictor=d + 'duration_predictor.int8.onnx', text_encoder=d + 'text_encoder.int8.onnx',
            vector_estimator=d + 'vector_estimator.int8.onnx', vocoder=d + 'vocoder.int8.onnx',
            tts_json=d + 'tts.json', unicode_indexer=d + 'unicode_indexer.bin', voice_style=d + 'voice.bin')
        _tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(supertonic=supertonic, num_threads=1)))
    return _tts


def dire(tache):
    lettre, texte = tache
    fichier = CACHE / 'morceaux' / f'{cle(lettre, texte)}.npy'
    if fichier.exists():
        return np.load(fichier)
    import sherpa_onnx as so
    g = so.GenerationConfig()
    g.sid, g.num_steps, g.speed = LOCUTEURS[lettre][1], 16, 1.0
    g.extra['lang'] = 'en'
    audio = _moteur().generate(a_dire(texte), g)
    if audio.sample_rate != SR:
        raise RuntimeError(f'Fréquence inattendue : {audio.sample_rate}')
    x = np.array(audio.samples, np.float32)
    # Retire le silence de début et de fin.
    pas = SR // 100
    forts = np.where([np.abs(x[i:i + pas]).max() > .012 for i in range(0, len(x), pas)])[0]
    x = x[max(0, forts[0] - 3) * pas:(forts[-1] + 8) * pas]
    x = x * (.09 / np.sqrt(np.mean(x[np.abs(x) > .01] ** 2)))
    temporaire = fichier.with_suffix(f'.{os.getpid()}.npy')
    np.save(temporaire, x)
    temporaire.replace(fichier)
    return x


def carillon():
    t = np.arange(int(SR * 2.2)) / SR
    a = np.zeros_like(t)
    for i, f in enumerate((392, 587.33, 783.99)):
        d = np.clip(t - i * .16, 0, None)
        a += np.sin(2 * np.pi * f * d) * np.exp(-2.6 * d) * (1 - np.exp(-60 * d))
    return (a * .07).astype(np.float32)


def main(script, sortie):
    sections = lire_script(script)
    modele(VOIX)
    (CACHE / 'morceaux').mkdir(parents=True, exist_ok=True)
    taches = [(l, m) for _, reps in sections for l, r in reps for m in morceaux(r)]
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        sons = iter(list(ex.map(dire, taches, chunksize=2)))
    hasard = np.random.default_rng(3)
    piste, n, plan, bouts = [], 0, [], []

    def ajoute(a):
        nonlocal n
        piste.append(a)
        n += len(a)

    def silence(s):
        ajoute(np.zeros(int(SR * s), np.float32))

    for titre, repliques in sections:
        if n:
            silence(.6)
        section = {'t': round(n / SR, 2), 'titre': titre, 'repliques': []}
        plan.append(section)
        ajoute(carillon())
        for lettre, replique in repliques:
            section['repliques'].append({'t': round(n / SR, 2), 'qui': LOCUTEURS[lettre][0], 'texte': replique})
            parts = morceaux(replique)
            for i, m in enumerate(parts):
                a = next(sons)
                bouts.append([n, n + len(a), m])
                ajoute(a)
                if i < len(parts) - 1:
                    silence(hasard.uniform(.22, .38))
                else:
                    silence(.12 if len(m) < 45 else hasard.uniform(.18, .42))
    sf.write(sortie, np.concatenate(piste), SR)
    with open(sortie + '.json', 'w') as f:
        json.dump({'duree': round(n / SR), 'sections': plan, 'morceaux': bouts}, f, ensure_ascii=False)
    print(f'{n / SR / 60:.1f} minutes, {len(taches)} morceaux')


if __name__ == '__main__':
    main(*sys.argv[1:3])
