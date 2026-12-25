"""Outils du streaming (réponse affichée pendant qu'elle s'écrit, dite phrase par phrase).

Le modèle écrit un objet JSON {"reply": "...", "corrections": [...]} morceau par morceau :
ReplyExtractor en sort le texte de "reply" au fil de l'eau, sans attendre la fin du JSON,
et SentenceSplitter le coupe en phrases pour la synthèse vocale.
"""
import json
import re

_REPLY_KEY = re.compile(r'"reply"\s*:\s*"')
_ESCAPES = {'"': '"', "\\": "\\", "/": "/", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t"}


class ReplyExtractor:
    """Reçoit le JSON brut par morceaux, rend à chaque fois le texte de "reply" apparu depuis."""

    def __init__(self):
        self.raw = ""
        self.pos = -1       # début du texte de "reply" dans raw (-1 : clé pas encore vue)
        self.done = False   # guillemet fermant atteint
        self.text = ""      # texte de "reply" décodé jusqu'ici

    def feed(self, chunk: str) -> str:
        self.raw += chunk
        if self.done:
            return ""
        if self.pos < 0:
            m = _REPLY_KEY.search(self.raw)
            if not m:
                return ""
            self.pos = m.end()
        out = []
        i = self.pos
        while i < len(self.raw):
            c = self.raw[i]
            if c == '"':
                self.done = True
                i += 1
                break
            if c == "\\":
                if i + 1 >= len(self.raw):
                    break  # échappement coupé entre deux morceaux : on attend la suite
                e = self.raw[i + 1]
                if e == "u":
                    if i + 6 > len(self.raw):
                        break
                    try:
                        out.append(json.loads(f'"{self.raw[i:i + 6]}"'))
                    except ValueError:
                        pass
                    i += 6
                    continue
                out.append(_ESCAPES.get(e, e))
                i += 2
                continue
            out.append(c)
            i += 1
        self.pos = i
        piece = "".join(out)
        self.text += piece
        return piece


# Fin de phrase : ponctuation (et guillemet ou parenthèse fermants éventuels) suivie d'un blanc
_SENTENCE_END = re.compile(r'[.!?…]+["»”’)\]]*\s+')


class SentenceSplitter:
    """Découpe le texte reçu par morceaux en phrases complètes, prêtes pour la voix."""

    MIN_CHARS = 12  # « Oh! », « Yes. » : trop courts seuls, collés à la phrase suivante

    def __init__(self):
        self.buf = ""

    def feed(self, text: str) -> list[str]:
        self.buf += text
        out, start = [], 0
        for m in _SENTENCE_END.finditer(self.buf):
            candidate = self.buf[start:m.end()].strip()
            if len(candidate) >= self.MIN_CHARS:
                out.append(candidate)
                start = m.end()
        self.buf = self.buf[start:]
        return out

    def flush(self) -> list[str]:
        rest, self.buf = self.buf.strip(), ""
        return [rest] if rest else []


def split_sentences(text: str) -> list[str]:
    s = SentenceSplitter()
    return s.feed(text) + s.flush()
