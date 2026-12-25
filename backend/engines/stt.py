import base64
import io
from dataclasses import dataclass

import numpy as np
import soundfile as sf

SAMPLE_RATE = 16000  # Whisper travaille en 16 kHz mono


@dataclass
class WordInfo:
    word: str           # mot tel que transcrit, sans espaces ni ponctuation
    start: float        # secondes
    end: float
    probability: float  # confiance de Whisper (0–1) : basse = mot mal compris, souvent mal prononcé


@dataclass
class Transcription:
    text: str
    words: list[WordInfo]
    audio: np.ndarray   # audio décodé (16 kHz mono), pour découper les mots


class SpeechToText:
    def __init__(self, model_size="small", device="cpu", compute_type="int8"):
        from faster_whisper import WhisperModel  # import tardif : lourd à charger
        self.model = WhisperModel(model_size, device=device, compute_type=compute_type)

    def transcribe(self, audio_bytes: bytes, lang: str) -> Transcription:
        from faster_whisper.audio import decode_audio
        # webm/opus, mp4, wav… sont décodés ici une seule fois
        audio = decode_audio(io.BytesIO(audio_bytes), sampling_rate=SAMPLE_RATE)
        segments, _info = self.model.transcribe(
            audio,
            language=lang,         # "fr" ou "en" : la langue apprise
            vad_filter=True,       # ignore les silences
            beam_size=1,           # plus rapide sur CPU
            word_timestamps=True,  # début, fin et confiance de chaque mot (prononciation)
        )
        texts, words = [], []
        for s in segments:
            texts.append(s.text.strip())
            for w in s.words or []:
                clean = w.word.strip().strip(".,!?;:«»\"“”()").strip()
                if clean:
                    words.append(WordInfo(clean, w.start, w.end, w.probability))
        return Transcription(" ".join(texts).strip(), words, audio)


def clip_b64(audio: np.ndarray, start: float, end: float, margin: float = 0.12) -> str:
    """Extrait [start, end] (avec une petite marge) en WAV base64 : pour rejouer un mot de l'utilisateur."""
    a = max(0, int((start - margin) * SAMPLE_RATE))
    b = min(len(audio), int((end + margin) * SAMPLE_RATE))
    buf = io.BytesIO()
    sf.write(buf, audio[a:b], SAMPLE_RATE, format="WAV", subtype="PCM_16")
    return base64.b64encode(buf.getvalue()).decode()


def doubtful_words(words: list[WordInfo], threshold: float, max_words: int = 3) -> list[WordInfo]:
    """Mots dont Whisper est peu sûr : candidats à une erreur de prononciation.

    Ignore les mots de moins de 3 lettres (trop peu fiables) et les nombres ; un même mot n'est gardé qu'une fois
    (sa pire occurrence) ; renvoie au plus `max_words` mots, du plus douteux au moins douteux.
    """
    worst: dict[str, WordInfo] = {}
    for w in words:
        if w.probability >= threshold or len(w.word) < 3 or not any(c.isalpha() for c in w.word):
            continue
        key = w.word.lower()
        if key not in worst or w.probability < worst[key].probability:
            worst[key] = w
    return sorted(worst.values(), key=lambda w: w.probability)[:max_words]
