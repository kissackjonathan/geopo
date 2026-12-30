"""Fabrique les sons arabes d'un ou plusieurs épisodes. Usage : voix_arabe.py 1 2 3

Voix : Lahgtna OmniVoice v2 (licence non commerciale), code de langue « lb » (libanais) ou « arq » (algérien).
Layla et Karim sont des voix inventées par le modèle ; voix/*.flac sert à garder le même timbre partout.
Chaque son est réécouté par Whisper ; s'il est mal compris, on retente avec un autre tirage et on garde le meilleur.
Compter environ 12 secondes de calcul par son sur 4 cœurs (processeur avec AMX). Tout est en cache : on peut relancer sans rien perdre.
Le bilan des sons douteux est affiché à la fin : à vérifier avant de publier.
"""
import difflib
import hashlib
import json
import os
import re
import sys
from pathlib import Path

# Sans cela, les deux moteurs de calcul se gênent et tout va deux fois moins vite.
os.environ.setdefault('OMP_WAIT_POLICY', 'PASSIVE')
os.environ.setdefault('KMP_BLOCKTIME', '0')

import numpy as np
import soundfile as sf

from commun import DIALECTE, ICI, LANGUE, lecon, morceaux_astuce, programme

SR = 24000
CACHE = Path.home() / '.cache' / ('geopo-arabe' if DIALECTE == 'libanais' else f'geopo-{DIALECTE}')
ESSAIS = 3
PHRASE_REPERE = "مَرْحَبا، كيفَك؟ إسْمي {}، وأنا مِن بَيْروت."
VOIX = {'L': ('layla', 'لَيْلى'), 'K': ('karim', 'كَريم')}
CHIFFRES = dict(zip('0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 25 29 30 40 50 60 70 80 90 100 200 1000'.split(),
                    ('صفر واحد تنين تلاته اربعه خمسه سته سبعه تماني تسعه عشره حدعش تنعش تلتعش اربعتعش خمستعش ستعش سبعتعش '
                     'تمنتعش تسعتعش عشرين خمسهوعشرين تسعهوعشرين تلاتين اربعين خمسين ستين سبعين تمانين تسعين ميه ميتين الف').split()))

# Mots que la voix dit mal : graphie donnée au modèle à la place (l'app garde l'orthographe du programme).
DIRE = {'تْنَيْن': 'إتْنَيْن', 'تْنَعِش': 'إتْنَعِش', 'رَقِم': 'رَءِم', 'أرْقام': 'أرْءام'}


def fichier(qui, ar):
    return CACHE / f"{qui}-{hashlib.sha1(ar.encode()).hexdigest()[:16]}.wav"


def variantes(ar):
    return [v.strip() for v in ar.split(' / ')]


def sons(num):
    """Tous les (voix, texte arabe) d'un épisode. Les mots sont dits par les deux voix."""
    liste = [(q, v) for m in programme()[num - 1]['mots'] for v in variantes(m['ar']) for q in 'LK']
    l = lecon(num)
    liste += [('L', m[1]) for m in morceaux_astuce(l['astuce']) if m[0] == 'ar']
    for p in l['phrases'] + l['dialogue']:
        # Le mot à mot est toujours dit par Layla.
        liste += [(p['qui'], p['ar'])] + [('L', m['ar']) for m in p['mots']]
    return list(dict.fromkeys(liste))


def squelette(t):
    """Texte réduit aux consonnes utiles, pour comparer ce qui est écrit et ce que Whisper entend."""
    t = t.translate(str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789'))
    t = re.sub(r'\d+', lambda m: CHIFFRES.get(m[0], m[0]), t)
    t = re.sub(r'[^\u0621-\u064a ]', '', t.replace('ـ', ''))
    # La voyelle finale et le coup de glotte s'écrivent de plusieurs façons : on les ramène à une seule.
    t = ' '.join(re.sub(r'(?<=..)[اهىةع]+$', '', m) for m in t.split())
    t = t.replace(' ', '').translate(str.maketrans('أإآىةقؤئءثذضظصط', 'ااايهااااتددضست'))
    return re.sub(r'(.)\1+', r'\1', t)


def fabriquer(liste):
    """Enregistre dans le cache tous les (voix, texte arabe) de la liste qui n'y sont pas."""
    CACHE.mkdir(parents=True, exist_ok=True)
    faire = [s for s in dict.fromkeys(liste) if not fichier(*s).exists()]
    print(len(faire), 'sons à faire', flush=True)
    if faire:
        os.environ.setdefault('HF_HUB_DISABLE_XET', '1')
        import torch
        import torchaudio
        from faster_whisper import WhisperModel
        from huggingface_hub import snapshot_download
        from omnivoice import OmniVoice
        torch.set_num_threads(os.cpu_count())
        base = Path(os.environ.get('MODELE_ARABE') or snapshot_download('oddadmix/lahgtna-omnivoice-v2'))
        if not (base / 'audio_tokenizer').exists():
            decodeur = snapshot_download('k2-fsa/OmniVoice', allow_patterns='audio_tokenizer/*')
            (base / 'audio_tokenizer').symlink_to(Path(decodeur) / 'audio_tokenizer')
        drapeaux = Path('/proc/cpuinfo').read_text()
        rapide = torch.bfloat16 if 'avx512_bf16' in drapeaux or 'amx_bf16' in drapeaux else torch.float32
        modele = OmniVoice.from_pretrained(str(base), device_map='cpu', dtype=rapide)
        oreille = WhisperModel(os.environ.get('MODELE_ECOUTE', 'medium'), device='cpu', compute_type='int8', cpu_threads=os.cpu_count())
        repere = {}
        for q, (nom, prenom) in VOIX.items():
            x, sr = sf.read(ICI / 'voix' / f'{nom}.flac', dtype='float32')
            repere[q] = modele.create_voice_clone_prompt(ref_audio=(torch.tensor(x)[None], sr), ref_text=PHRASE_REPERE.format(prenom))
        for i, (q, ar) in enumerate(faire, 1):
            mieux = None
            for essai in range(ESSAIS):
                torch.manual_seed(100 + essai)
                texte = DIRE.get(ar, ar)
                texte = texte if texte[-1] in '.؟!' else texte + '.'
                x = np.asarray(modele.generate(text=texte, language=LANGUE, voice_clone_prompt=repere[q], num_step=16)[0], np.float32)
                entendu = ' '.join(s.text for s in oreille.transcribe(
                    torchaudio.functional.resample(torch.tensor(np.pad(x, 6000)), SR, 16000).numpy(), language='ar', beam_size=3)[0])
                note = difflib.SequenceMatcher(None, squelette(ar), squelette(entendu)).ratio()
                if mieux is None or note > mieux[0]:
                    mieux = (note, x, entendu.strip())
                if note >= .85:
                    break
            sf.write(fichier(q, ar), mieux[1], SR)
            fichier(q, ar).with_suffix('.json').write_text(json.dumps({'qui': q, 'ar': ar, 'entendu': mieux[2], 'note': round(mieux[0], 2)}, ensure_ascii=False))
            print(f'{i}/{len(faire)} {q} {mieux[0]:.2f} {len(mieux[1]) / SR:.1f}s | {ar} | {mieux[2]}', flush=True)


def bilan(nom, liste):
    """Les sons que Whisper a mal compris."""
    for q, ar in liste:
        b = json.loads(fichier(q, ar).with_suffix('.json').read_text())
        if b['note'] < .75:
            print(f"  {nom} {q} {b['note']:.2f} | {ar} | {b['entendu']}")


def main(nums):
    fabriquer([s for n in nums for s in sons(n)])
    print('À vérifier :')
    for n in nums:
        bilan(f'épisode {n}', sons(n))


if __name__ == '__main__':
    main([int(n) for n in sys.argv[1:]])
