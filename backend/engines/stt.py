import io


class SpeechToText:
    def __init__(self, model_size="small", device="cpu", compute_type="int8"):
        from faster_whisper import WhisperModel  # import tardif : lourd à charger
        self.model = WhisperModel(model_size, device=device, compute_type=compute_type)

    def transcribe(self, audio_bytes: bytes, lang: str) -> str:
        segments, _info = self.model.transcribe(
            io.BytesIO(audio_bytes),  # webm/opus, mp4, wav… sont décodés automatiquement
            language=lang,            # "fr" ou "en" : la langue apprise
            vad_filter=True,          # ignore les silences
            beam_size=1,              # plus rapide sur CPU
        )
        return " ".join(s.text.strip() for s in segments).strip()
