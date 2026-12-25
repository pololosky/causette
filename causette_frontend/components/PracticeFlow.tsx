"use client";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { HeaderProps } from "@/components/Header";
import Modal from "@/components/Modal";
import SetupStep from "@/components/SetupStep";
import SpeakingRoom from "@/components/speaking/SpeakingRoom";
import WritingChat from "@/components/writing/WritingChat";
import type { Mode, Settings } from "@/lib/api";
import { getAudioContext } from "@/lib/audio";
import { clearConversation, conversationKey } from "@/lib/conversation";
import type { ScenarioId } from "@/lib/scenarios";
import { DEFAULT_SETTINGS, saveSettings, useStoredSettings } from "@/lib/settings";

/** Parcours d'un mode : choix des langues, puis pratique (écrite ou orale). */
export default function PracticeFlow({ mode }: { mode: Mode }) {
  const stored = useStoredSettings();
  const [active, setActive] = useState<Settings | null>(null);
  const [resets, setResets] = useState(0);
  const [summaryOpen, setSummaryOpen] = useState(false); // bilan de fin de conversation
  const [confirmOpen, setConfirmOpen] = useState(false); // « Nouvelle conversation » de l'en-tête : on demande d'abord

  if (stored === undefined) return null; // localStorage pas encore lu (rendu serveur)

  if (!active) {
    return (
      <SetupStep
        key={stored ? "stored" : "default"} // repart des derniers réglages une fois localStorage lu
        mode={mode}
        initial={stored ?? DEFAULT_SETTINGS}
        onStart={(s) => {
          // Le clic sur « Commencer » débloque le son : Causette peut dire son accueil à l'oral
          if (mode === "speaking") void getAudioContext();
          saveSettings(s);
          setActive(s);
        }}
      />
    );
  }

  const key = conversationKey(mode, active);
  /** Efface la conversation et repart de zéro (depuis le bilan : le choix est déjà explicite). */
  function newConversation() {
    clearConversation(key);
    setSummaryOpen(false);
    setConfirmOpen(false);
    setResets((n) => n + 1); // nouvelle clé React : le composant repart de zéro
  }
  /** Fin de mission : en lancer une autre, depuis le début (une ancienne partie de cette mission est effacée). */
  function switchScenario(id: ScenarioId) {
    const next = { ...active!, scenario: id };
    clearConversation(conversationKey(mode, next));
    saveSettings(next);
    setSummaryOpen(false);
    setActive(next); // autre clé de conversation : le mode repart avec la nouvelle situation
  }
  const summary = {
    summaryOpen,
    onCloseSummary: () => setSummaryOpen(false),
    onNewConversation: newConversation,
    onSwitchScenario: switchScenario,
  };
  // L'en-tête est affiché par le mode : lui seul connaît les messages (nombre de corrections)
  const header: HeaderProps = {
    mode,
    settings: active,
    onChangeSettings: () => setActive(null),
    onNewConversation: () => setConfirmOpen(true),
    onSummary: () => setSummaryOpen(true),
  };

  return (
    // Hauteur de l'écran, sans défilement de la page : seule la liste des messages défile (mode écrit)
    <div className="flex h-dvh flex-col overflow-hidden">
      {mode === "writing" ? (
        <WritingChat key={`${key}-${resets}`} settings={active} header={header} {...summary} />
      ) : (
        <SpeakingRoom key={`${key}-${resets}`} settings={active} header={header} {...summary} />
      )}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        icon={<RotateCcw className="size-5" />}
        title="Nouvelle conversation ?"
        closeLabel="Annuler"
        footer={
          <>
            <button type="button" onClick={() => setConfirmOpen(false)} className="btn btn-outline">
              Annuler
            </button>
            <button type="button" onClick={newConversation} className="btn btn-dark">
              Effacer et recommencer
            </button>
          </>
        }
      >
        <p className="text-ink">La conversation en cours et ses corrections seront effacées.</p>
      </Modal>
    </div>
  );
}
