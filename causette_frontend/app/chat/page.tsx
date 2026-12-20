"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import MessageBubble, { type ChatMessage } from "@/components/MessageBubble";
import Recorder from "@/components/Recorder";
import { type Msg, type TutorResponse, playAudio, sendText, sendVoice } from "@/lib/api";
import { GREETINGS, useStoredSettings } from "@/lib/settings";

export default function ChatPage() {
  const router = useRouter();
  const settings = useStoredSettings();
  const [messages, setMessages] = useState<ChatMessage[]>([]); // sans le message d'accueil
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (settings === null) router.replace("/"); // aucun réglage : retour à l'écran 1
  }, [settings, router]);

  const all: ChatMessage[] = settings
    ? [{ role: "assistant", content: GREETINGS[settings.target_lang] }, ...messages]
    : [];

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const history = (): Msg[] => all.map(({ role, content }) => ({ role, content }));

  async function handle(userText: string | null, call: () => Promise<TutorResponse>) {
    setBusy(true);
    setError(null);
    // message écrit : affiché tout de suite ; message vocal : affiché après transcription
    const idx = messages.length;
    if (userText) setMessages((m) => [...m, { role: "user", content: userText }]);
    try {
      const res = await call();
      const content = res.transcript ?? userText ?? "";
      if (!content) {
        setError("Je n'ai rien entendu, réessaie.");
        return;
      }
      setMessages((m) => {
        const next = [...m];
        const userMsg: ChatMessage = { role: "user", content, corrections: res.corrections };
        if (userText) next[idx] = userMsg;
        else next.push(userMsg);
        next.push({ role: "assistant", content: res.reply, audio_b64: res.audio_b64 });
        return next;
      });
      playAudio(res.audio_b64);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || !settings || busy) return;
    setInput("");
    const h = history();
    handle(text, () => sendText(settings, text, h));
  }

  function onAudio(blob: Blob) {
    if (!settings) return;
    const h = history();
    handle(null, () => sendVoice(settings, blob, h));
  }

  if (!settings) return null;

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 p-4 dark:border-zinc-800">
        <h1 className="text-xl font-bold">Causette</h1>
        <Link href="/" className="text-sm text-blue-600">
          {settings.native_lang.toUpperCase()} → {settings.target_lang.toUpperCase()} · {settings.level}
        </Link>
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4">
        {all.map((m, i) => (
          <MessageBubble key={i} msg={m} onReplay={() => playAudio(m.audio_b64 ?? null)} />
        ))}
        {busy && <p className="text-sm text-zinc-500">Causette réfléchit…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div ref={bottom} />
      </div>

      <form onSubmit={onSubmit} className="flex gap-2 border-t border-zinc-200 p-4 dark:border-zinc-800">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={1000}
          placeholder="Écris ton message…"
          className="flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button type="submit" disabled={busy || !input.trim()} className="rounded-full bg-zinc-900 px-5 py-2 text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900">
          Envoyer
        </button>
        <Recorder onAudio={onAudio} disabled={busy} />
      </form>
    </main>
  );
}
