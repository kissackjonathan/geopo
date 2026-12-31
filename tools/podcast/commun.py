"""Réglages partagés du podcast : modèles gratuits, voix, prononciation, découpage du script."""
import hashlib
import re
import subprocess
from pathlib import Path

CACHE = Path.home() / '.cache' / 'geopo-podcast'
DEPOT = 'https://github.com/k2-fsa/sherpa-onnx/releases/download/'
VOIX = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11'
ECOUTE = 'sherpa-onnx-whisper-base.en'
ARCHIVES = {VOIX: 'tts-models/', ECOUTE: 'asr-models/'}

# Lettre du script -> (nom affiché, numéro de voix Supertonic 3). Voix choisies par john le 24/12/2026.
LOCUTEURS = {'I': ('Ines', 1), 'J': ('John', 9)}

# Noms que la voix prononce mal : écriture phonétique à l'anglaise.
PRONONCIATION = {
    'Ines': 'Eeness', 'Bouchaour': 'Boosha-oor', 'Geopo': 'Geo-poh',
    'Volodymyr': 'Volodimeer', 'Gerasimov': 'Gherassimov', 'Kerch': 'Kertch', 'Kherson': 'Kher-sonn',
    'Aleksandar': 'Alexander', 'Vucic': 'Vuchich', 'Gadi': 'Gaddi', 'Mar-a-Lago': 'Mar-ah-Lahgo',
    'Hormuz': 'Hormooz', 'Liberman': 'Leeberman', 'Jorge Moreira da Silva': 'Zhorzh Moraira da Silva',
    'Houthis': 'Hoothies', 'Riyadh': 'Ree-yahd', 'Yanbu': 'Yanboo', 'Rafah': 'Raffa', 'Nyala': 'Nyahla',
    'Kivu': 'Keevoo', 'Diaz-Canel': 'Diaz Canel', 'Siegmund': 'Zygmund', 'Merz': 'Mertz',
    'Guterres': 'Gooterress', 'Hammarskjold': 'Hammer-shold', 'Malacca': 'Mallacka',
    'Afonso de Albuquerque': 'Afonso de Albukerky', 'Tome Pires': 'Tomay Peersh', 'Aceh': 'Ah-chay',
    'Johor': 'Johore', 'Mirski': 'Meerskee', 'Makassar': 'Mackassar', 'Zhejiang': 'Juh-jyang',
    'Guangdong': 'Gwang-dong', 'Gwadar': 'Guadar', 'Djibouti': 'Jibooty', 'Addis Ababa': 'Addis Abbaba',
    'Nvidia': 'En-vidia', 'C S I S': 'C.S.I.S.', 'FP-7': 'F.P. seven', 'H200': 'H two hundred',
    'Kh-101': 'K.H. one oh one', 'J D Vance': 'J.D. Vance', 'Saicic': 'Sah-ee-chich', 'Novi Sad': 'Novee Sahd',
    'Mykolaiv': 'Mikolayiv', 'Bryansk': 'Bree-ansk', 'Abu Issa': 'Aboo Eessa', 'Bekaa': 'Bekah', 'Aoun': 'Ah-oon',
    'Pezeshkian': 'Pezesh-kee-ahn', 'Khatami': 'Hahtamee', 'Taiz': 'Tah-eez', 'Gallabat': 'Gallah-baht', 'Deby': 'Debby',
    'Bundibugyo': 'Boondee-boojo', 'Arbenz': 'Arbens', 'Noriega': 'Noree-ayga', 'Drago': 'Drahgo', 'Chancay': 'Chan-kye',
    'Lula': 'Loola', 'Jair Bolsonaro': 'Zha-eer Bolsonahro', 'Guantanamo': 'Gwantanamo', 'Bessent': 'Bessant',
    'Raul': 'Rah-ool', 'Rodriguez': 'Rodreegez', 'Sabatini': 'Sabateeny', 'Lgov': 'Luh-goff', 'Kryvyi Rih': 'Krivee Ree',
    'Meduza': 'Medooza', 'Erdogan': 'Erdowan', 'Jazan': 'Jah-zahn', 'Jeddah': 'Jedda', 'Fujairah': 'Foojyra',
    'Eisenkot': 'Eyezen-kot', 'Gedaref': 'Geddaref', 'Mahamid': 'Mahameed', 'Diffa': 'Deefa', 'Mokoko': 'Mokohko',
    'Sassou Nguesso': 'Sassoo En-gesso', 'Okombi Salissa': 'Oh-kombee Salissa', 'Andre': 'Ondray', 'Grynspan': 'Grinspan',
    'Nusseibeh': 'Noossaybeh', 'Dhaka': 'Dacka', 'Hasina': 'Hasseena', 'ExComm': 'Ex-Com', 'B-59': 'B fifty-nine',
    'Dobrynin': 'Dobreenin', 'Arkhipov': 'Arheepoff', 'Savitsky': 'Saveetsky', 'Maslennikov': 'Maslennikoff',
    'Khrushchev': 'Kroosh-choff', 'Tojo': 'Toh-joh', 'McGeorge': 'Mac George', 'F-35': 'F thirty-five', 'S-400': 'S four hundred',
    'U-2': 'U two', 'ASML': 'A.S.M.L.',
}
_NOMS = re.compile(r'\b(' + '|'.join(sorted(map(re.escape, PRONONCIATION), key=len, reverse=True)) + r')\b')
_UNITES = ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen '
           'sixteen seventeen eighteen nineteen').split()
_DIZAINES = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split()


def modele(nom):
    """Dossier du modèle, téléchargé au premier usage."""
    dossier = CACHE / nom
    if not dossier.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        archive = CACHE / f'{nom}.tar.bz2'
        subprocess.run(['curl', '-sfL', '-o', archive, f'{DEPOT}{ARCHIVES[nom]}{nom}.tar.bz2'], check=True)
        subprocess.run(['tar', 'xjf', archive, '-C', CACHE], check=True)
        archive.unlink()
    return dossier


def _deux(n):
    if n < 20:
        return _UNITES[n]
    return _DIZAINES[n // 10] + ('' if n % 10 == 0 else '-' + _UNITES[n % 10])


def _annee(m):
    n = int(m.group())
    if n % 1000 == 0:
        return _UNITES[n // 1000] + ' thousand'
    if 2000 < n < 2010:
        return 'two thousand and ' + _UNITES[n - 2000]
    siecle, reste = divmod(n, 100)
    if reste == 0:
        return _deux(siecle) + ' hundred'
    return _deux(siecle) + ' ' + ('oh ' + _UNITES[reste] if reste < 10 else _deux(reste))


def a_dire(texte):
    """Texte tel que la voix doit le lire (années en lettres, noms réécrits)."""
    texte = re.sub(r'\b(1[0-9]\d\d|20\d\d)\b', _annee, texte)
    return _NOMS.sub(lambda m: PRONONCIATION[m.group()], texte)


def lire_script(chemin):
    """[(titre de section, [(lettre, réplique), ...]), ...]"""
    sections = []
    for ligne in Path(chemin).read_text().splitlines():
        ligne = ligne.strip()
        if ligne.startswith('## '):
            sections.append((ligne[3:], []))
        elif ligne:
            lettre, texte = ligne.split(': ', 1)
            if lettre not in LOCUTEURS:
                raise ValueError(f'Locuteur inconnu : {ligne[:60]}')
            sections[-1][1].append((lettre, texte))
    return sections


def morceaux(replique, limite=230):
    """Coupe une réplique en groupes de phrases assez courts pour la voix."""
    sortie = []
    for phrase in re.split(r'(?<=[.?!])\s+', replique):
        if sortie and len(sortie[-1]) + len(phrase) < limite:
            sortie[-1] += ' ' + phrase
        else:
            sortie.append(phrase)
    return sortie


def cle(lettre, texte):
    return hashlib.sha1(f'{VOIX}|{LOCUTEURS[lettre][1]}|{a_dire(texte)}'.encode()).hexdigest()
