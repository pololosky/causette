import type { Correction } from "@/lib/api";
import CorrectionCard from "./CorrectionCard";

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  corrections?: Correction[];
  audio_b64?: string | null;
};

export default function MessageBubble({ msg, onReplay }: { msg: ChatMessage; onReplay?: () => void }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex flex-col gap-2 ${isUser ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-2 ${
          isUser ? "bg-blue-600 text-white" : "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        }`}
      >
        {msg.content}
        {!isUser && msg.audio_b64 && onReplay && (
          <button type="button" onClick={onReplay} className="ml-2 text-sm opacity-70 hover:opacity-100" aria-label="Réécouter">
            🔊
          </button>
        )}
      </div>
      {isUser && msg.corrections && msg.corrections.length > 0 && (
        <div className="flex max-w-[80%] flex-col gap-2">
          {msg.corrections.map((c, i) => (
            <CorrectionCard key={i} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}
