const API = process.env.NEXT_PUBLIC_API_URL!;
let cached: { token: string; exp: number } | null = null;

async function getToken(): Promise<string> {
  if (cached && Date.now() < cached.exp) return cached.token;
  const r = await fetch("/api/token", { method: "POST" });
  if (!r.ok) throw new Error(`Jeton refusé (${r.status})`);
  const { token } = await r.json();
  cached = { token, exp: Date.now() + 14 * 60 * 1000 }; // renouvelé avant expiration
  return token;
}

export type Lang = "fr" | "en";
export type Level = "A1" | "A2" | "B1" | "B2" | "C1";
export type Correction = { original: string; corrected: string; explanation: string };
export type TutorResponse = {
  transcript: string | null;
  reply: string;
  corrections: Correction[];
  audio_b64: string | null;
  provider: string | null;
};
export type Settings = { native_lang: Lang; target_lang: Lang; level: Level };
export type Msg = { role: "user" | "assistant"; content: string };

export async function sendText(s: Settings, message: string, history: Msg[]): Promise<TutorResponse> {
  const r = await fetch(`${API}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
    body: JSON.stringify({ ...s, message, history, want_audio: true }),
  });
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

export async function sendVoice(s: Settings, audio: Blob, history: Msg[]): Promise<TutorResponse> {
  const form = new FormData();
  const ext = audio.type.includes("mp4") ? "mp4" : "webm";
  form.append("audio", audio, `audio.${ext}`);
  form.append("native_lang", s.native_lang);
  form.append("target_lang", s.target_lang);
  form.append("level", s.level);
  form.append("history", JSON.stringify(history));
  const r = await fetch(`${API}/api/voice`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getToken()}` },
    body: form,
  });
  if (!r.ok) throw new Error(`Erreur ${r.status}`);
  return r.json();
}

export function playAudio(b64: string | null) {
  if (b64) new Audio(`data:audio/wav;base64,${b64}`).play().catch(() => {});
}
