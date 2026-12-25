"use client";
import { ListChecks } from "lucide-react";
import CorrectionsRecap from "@/components/CorrectionsRecap";
import type { ChatMessage } from "@/components/MessageBubble";
import Modal from "@/components/Modal";
import type { Lang } from "@/lib/api";

/** Bouton « Corrections » de l'en-tête : toutes les corrections depuis le début, sans remonter la conversation. */
export default function CorrectionsDialog({
  open,
  onClose,
  messages,
  lang,
  onJump,
}: {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  lang: Lang;
  onJump?: (index: number) => void; // mode écrit : fermer et retrouver le message dans le fil
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      icon={<ListChecks className="size-5" />}
      title="Toutes les corrections"
      subtitle="Depuis le début de la conversation"
      closeLabel="Fermer les corrections"
    >
      <CorrectionsRecap messages={messages} lang={lang} onJump={onJump} />
    </Modal>
  );
}
