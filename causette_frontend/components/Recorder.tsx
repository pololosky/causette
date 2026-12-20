"use client";
import { useRef, useState } from "react";

export default function Recorder({ onAudio, disabled }: { onAudio: (b: Blob) => void; disabled?: boolean }) {
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);

  async function start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Safari ne gère pas le webm : on prend le premier format supporté
    const mimeType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    rec.current = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunks.current = [];
    rec.current.ondataavailable = (e) => chunks.current.push(e.data);
    rec.current.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      onAudio(new Blob(chunks.current, { type: rec.current?.mimeType }));
    };
    rec.current.start();
    setRecording(true);
  }

  function stop() {
    rec.current?.stop();
    setRecording(false);
  }

  return (
    <button
      type="button"
      onClick={recording ? stop : start}
      disabled={disabled && !recording}
      className={`rounded-full px-5 py-3 text-white disabled:opacity-50 ${recording ? "bg-red-600" : "bg-blue-600"}`}
    >
      {recording ? "⏹ Arrêter" : "🎤 Parler"}
    </button>
  );
}
