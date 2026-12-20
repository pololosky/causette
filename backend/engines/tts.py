import base64
import io
import os
import wave

import numpy as np
import soundfile as sf

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")


class KokoroTTS:
    # 'a' = anglais américain, 'f' = français
    LANG = {"en": ("a", "af_heart"), "fr": ("f", "ff_siwis")}

    def __init__(self):
        from kokoro import KPipeline
        self.pipelines = {lang: KPipeline(lang_code=code) for lang, (code, _) in self.LANG.items()}

    def synthesize_b64(self, text: str, lang: str) -> str:
        _, voice = self.LANG[lang]
        chunks = [np.asarray(audio) for _, _, audio in self.pipelines[lang](text, voice=voice)]
        buf = io.BytesIO()
        sf.write(buf, np.concatenate(chunks), 24000, format="WAV")
        return base64.b64encode(buf.getvalue()).decode()


class PiperTTS:
    # Télécharger les voix dans backend/models :
    # python -m piper.download_voices fr_FR-siwis-medium en_US-lessac-medium
    VOICES = {"fr": "fr_FR-siwis-medium.onnx", "en": "en_US-lessac-medium.onnx"}

    def __init__(self):
        from piper import PiperVoice
        self.voices = {
            lang: PiperVoice.load(os.path.join(MODELS_DIR, f)) for lang, f in self.VOICES.items()
        }

    def synthesize_b64(self, text: str, lang: str) -> str:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            self.voices[lang].synthesize_wav(text, wf)
        return base64.b64encode(buf.getvalue()).decode()


def build_tts(engine: str):
    return KokoroTTS() if engine == "kokoro" else PiperTTS()
