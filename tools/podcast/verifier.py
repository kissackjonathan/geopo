"""Réécoute l'épisode avec Whisper et affiche les écarts avec le script. Usage : verifier.py episode.wav

Noms propres mal transcrits et orthographe américaine : normal. À corriger : des mots ou des phrases qui manquent.
Whisper invente parfois « buzzer » ou « audio out » en fin de phrase.
"""
import difflib
import json
import os
import re
import sys
from concurrent.futures import ProcessPoolExecutor

import soundfile as sf
from scipy.signal import resample_poly

from commun import ECOUTE, modele

_oreille = None


def ecoute(a):
    global _oreille
    import sherpa_onnx as so
    if _oreille is None:
        d = str(modele(ECOUTE)) + '/base.en-'
        _oreille = so.OfflineRecognizer.from_whisper(d + 'encoder.int8.onnx', d + 'decoder.int8.onnx', d + 'tokens.txt', num_threads=1)
    s = _oreille.create_stream()
    s.accept_waveform(16000, a)
    _oreille.decode_stream(s)
    return s.result.text


def mots(s):
    return re.findall(r"[a-z0-9']+", s.lower())


def main(wav):
    x, sr = sf.read(wav, dtype='float32')
    with open(wav + '.json') as f:
        bouts = json.load(f)['morceaux']
    modele(ECOUTE)
    sons = [resample_poly(x[a:b], 160, sr // 100).astype('float32') for a, b, _ in bouts]
    with ProcessPoolExecutor(os.cpu_count()) as ex:
        entendus = list(ex.map(ecoute, sons, chunksize=4))
    for (a, _, texte), entendu in zip(bouts, entendus):
        p, q = mots(texte), mots(entendu)
        ecarts = [f"{' '.join(p[i:j])} => {' '.join(q[k:l])}"
                  for op, i, j, k, l in difflib.SequenceMatcher(None, p, q, autojunk=False).get_opcodes()
                  if op != 'equal' and not re.fullmatch(r'[\d ]+(th|st|nd|rd)?', ' '.join(q[k:l]))]
        if ecarts:
            print(f'{int(a / sr // 60):02d}:{int(a / sr % 60):02d}', ' | '.join(ecarts))


if __name__ == '__main__':
    main(sys.argv[1])
