import base64
import io
import logging
import os
import threading
import wave
from pathlib import Path

import numpy as np
import soundfile as sf

log = logging.getLogger("tts")

MODELS_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "models")


class KokoroTTS:
    # 'a' = anglais américain, 'f' = français
    LANG = {"en": ("a", "af_heart"), "fr": ("f", "ff_siwis")}

    def __init__(self):
        from kokoro import KPipeline
        self.pipelines = {lang: KPipeline(lang_code=code) for lang, (code, _) in self.LANG.items()}

    def synthesize_b64(self, text: str, lang: str, speed: float = 1.0) -> str:
        _, voice = self.LANG[lang]
        chunks = [np.asarray(audio) for _, _, audio in self.pipelines[lang](text, voice=voice, speed=speed)]
        buf = io.BytesIO()
        sf.write(buf, np.concatenate(chunks), 24000, format="WAV")
        return base64.b64encode(buf.getvalue()).decode()


class PiperTTS:
    # Voix téléchargées automatiquement au premier chargement (~60 Mo chacune) dans
    # PIPER_VOICES_DIR (par défaut backend/models ; dans Docker, le volume /models/piper).
    VOICES = {"fr": "fr_FR-siwis-medium", "en": "en_US-lessac-medium"}

    def __init__(self):
        from piper_tts import PiperVoice, SynthesisConfig
        from piper_tts.download_voices import download_voice

        self.SynthesisConfig = SynthesisConfig

        voices_dir = Path(os.getenv("PIPER_VOICES_DIR") or MODELS_DIR)
        voices_dir.mkdir(parents=True, exist_ok=True)
        self.voices = {}
        for lang, name in self.VOICES.items():
            model = voices_dir / f"{name}.onnx"
            if not model.exists():
                log.info("Téléchargement de la voix Piper %s dans %s…", name, voices_dir)
                download_voice(name, voices_dir)
            self.voices[lang] = PiperVoice.load(str(model))

    def synthesize_b64(self, text: str, lang: str, speed: float = 1.0) -> str:
        buf = io.BytesIO()
        # length_scale > 1 = phonèmes plus longs = parole plus lente
        config = self.SynthesisConfig(length_scale=1 / speed) if speed != 1.0 else None
        with wave.open(buf, "wb") as wf:
            self.voices[lang].synthesize_wav(text, wf, syn_config=config)
        return base64.b64encode(buf.getvalue()).decode()


ENGINES = {"kokoro": KokoroTTS, "piper": PiperTTS}


class FallbackTTS:
    """Utilise le moteur choisi ; s'il ne se charge pas ou échoue, essaie l'autre.

    Les moteurs sont chargés au premier usage. Un moteur qui n'a pas pu se charger
    n'est plus retenté avant le redémarrage du back.
    """

    def __init__(self, preferred: str):
        if preferred not in ENGINES:
            raise ValueError(f"Moteur de voix inconnu : {preferred!r} (attendu : {', '.join(ENGINES)})")
        self.order = [preferred] + [name for name in ENGINES if name != preferred]
        self._loaded: dict[str, object] = {}
        self._broken: set[str] = set()
        self._lock = threading.Lock()
        self.last_engine: str | None = None  # moteur qui a produit le dernier audio

    def _get(self, name: str):
        with self._lock:
            if name in self._broken:
                return None
            if name not in self._loaded:
                try:
                    self._loaded[name] = ENGINES[name]()
                    log.info("Moteur de voix chargé : %s", name)
                except Exception:
                    log.exception("Impossible de charger le moteur de voix %s", name)
                    self._broken.add(name)
                    return None
            return self._loaded[name]

    def synthesize_b64(self, text: str, lang: str, speed: float = 1.0) -> str:
        last_error: Exception | None = None
        for name in self.order:
            engine = self._get(name)
            if engine is None:
                continue
            try:
                audio = engine.synthesize_b64(text, lang, speed)
            except Exception as e:
                log.exception("Échec de la synthèse avec %s", name)
                last_error = e
                continue
            if name != self.order[0]:
                log.warning("Voix produite par le moteur de secours %s", name)
            self.last_engine = name
            return audio
        if last_error is None:
            raise RuntimeError(
                f"Aucun moteur de voix n'a pu se charger ({', '.join(self.order)}) : voir les erreurs plus haut"
            )
        raise RuntimeError(f"Aucun moteur de voix disponible : {last_error}")


def build_tts(engine: str) -> FallbackTTS:
    return FallbackTTS(engine)
