import { useEffect, useState } from "react";
import type { ChatMessage } from "@/components/MessageBubble";
import type { Mode, Msg, Settings } from "./api";

/** Nombre de derniers messages envoyés au back (il en garde 20 pour le LLM). */
export const HISTORY_LIMIT = 20;
/** Nombre de messages gardés dans le navigateur par conversation. */
const STORED_LIMIT = 200;

/** Une conversation par mode et par réglages : FR→EN A2 à l'écrit, EN→FR B1 au restaurant à l'oral, etc. */
export function conversationKey(mode: Mode, s: Settings) {
  // La discussion libre garde la clé d'avant les mises en situation : les conversations déjà enregistrées restent.
  const scenario = s.scenario && s.scenario !== "free" ? `-${s.scenario}` : "";
  return `causette-conv-${mode}-${s.native_lang}-${s.target_lang}-${s.level}${scenario}`;
}

function load(key: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : null;
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function clearConversation(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // stockage refusé : rien n'était enregistré
  }
}

/**
 * Messages d'une conversation, sauvegardés dans le navigateur (localStorage) :
 * ils survivent au rechargement de la page. `initial` sert quand il n'y a rien d'enregistré.
 */
export function usePersistentMessages(key: string, initial: () => ChatMessage[] = () => []) {
  // Le composant n'est monté qu'après le choix des langues, donc côté navigateur : lecture directe sûre.
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = load(key);
    return saved.length ? saved : initial();
  });

  useEffect(() => {
    try {
      // Les extraits audio (prononciation) sont trop lourds pour le navigateur : on ne garde que le texte.
      const json = JSON.stringify(messages.slice(-STORED_LIMIT), (k, v) => (k.endsWith("_audio_b64") ? undefined : v));
      localStorage.setItem(key, json);
    } catch {
      // stockage plein ou désactivé (navigation privée) : la conversation reste en mémoire
    }
  }, [key, messages]);

  return [messages, setMessages] as const;
}

/** Historique à envoyer au back : rôles + textes des derniers messages. */
export function toHistory(messages: ChatMessage[]): Msg[] {
  return messages.slice(-HISTORY_LIMIT).map(({ role, content }) => ({ role, content }));
}
