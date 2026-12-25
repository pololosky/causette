import {
  BedDouble,
  BriefcaseBusiness,
  House,
  type LucideIcon,
  MessagesSquare,
  PlaneTakeoff,
  Shirt,
  Signpost,
  Stethoscope,
  UtensilsCrossed,
} from "lucide-react";
import type { Lang } from "./api";

/**
 * Mises en situation : Causette joue un rôle (serveur, recruteur…) et l'apprenant a une mission.
 * Les identifiants doivent être ceux de backend/scenarios.py (le back refuse les autres : 422) ;
 * le rôle que joue le modèle est décrit là-bas, ici seulement ce qu'on affiche.
 */
export type ScenarioId =
  | "free"
  | "restaurant"
  | "interview"
  | "airport"
  | "hotel"
  | "doctor"
  | "shopping"
  | "directions"
  | "neighbour";

export type Scenario = {
  id: ScenarioId;
  title: string;
  icon: LucideIcon;
  /** Ce que l'apprenant doit réussir, en français (vide pour la discussion libre). */
  mission: string;
  /** Étapes de la mission, cochées par le tuteur (identifiants de backend/scenarios.py). */
  steps?: { id: string; label: string }[];
  /** Première réplique de Causette, dans la langue pratiquée (absente = accueil habituel). */
  opening?: Record<Lang, string>;
  /** Idées de premiers messages (mode écrit). */
  starters?: Record<Lang, string[]>;
};

export const SCENARIOS: Scenario[] = [
  { id: "free", title: "Discussion libre", icon: MessagesSquare, mission: "" },
  {
    id: "restaurant",
    title: "Au restaurant",
    icon: UtensilsCrossed,
    mission: "Commande une entrée, un plat et une boisson, puis demande l'addition.",
    steps: [{ id: "starter", label: "Une entrée" }, { id: "main", label: "Un plat" }, { id: "drink", label: "Une boisson" }, { id: "bill", label: "L'addition" }],
    opening: {
      en: "Good evening, welcome! Here is the menu. Can I get you something to drink?",
      fr: "Bonsoir et bienvenue ! Voici la carte. Je vous sers quelque chose à boire ?",
    },
    starters: {
      en: ["A water please, and I want the soup for start.", "What do you recommend?"],
      fr: ["Je voudrais un eau gazeuse, s'il vous plaît.", "Qu'est-ce que vous me conseillez ?"],
    },
  },
  {
    id: "interview",
    title: "Entretien d'embauche",
    icon: BriefcaseBusiness,
    mission: "Présente-toi, parle de ton expérience et pose une question sur le poste.",
    steps: [{ id: "intro", label: "Te présenter" }, { id: "experience", label: "Ton expérience" }, { id: "question", label: "Une question sur le poste" }],
    opening: {
      en: "Hello, thank you for coming. Please, tell me a little about yourself.",
      fr: "Bonjour, merci d'être venu. Pouvez-vous vous présenter en quelques mots ?",
    },
    starters: {
      en: ["I work as a developer since three years.", "My name is Sam and I am very motivated."],
      fr: ["Je travaille comme vendeur depuis trois ans.", "Je suis très motivé par ce poste."],
    },
  },
  {
    id: "airport",
    title: "À l'aéroport",
    icon: PlaneTakeoff,
    mission: "Enregistre ta valise, choisis ta place et demande la porte d'embarquement.",
    steps: [{ id: "bag", label: "Enregistrer ta valise" }, { id: "seat", label: "Choisir ta place" }, { id: "gate", label: "La porte d'embarquement" }],
    opening: {
      en: "Good morning! Can I see your passport and ticket, please?",
      fr: "Bonjour ! Votre passeport et votre billet, s'il vous plaît.",
    },
    starters: {
      en: ["Here is my passport. I have one luggage.", "Can I have a seat near the window?"],
      fr: ["Voilà mon passeport. J'ai une valise.", "Je peux avoir une place côté hublot ?"],
    },
  },
  {
    id: "hotel",
    title: "À l'hôtel",
    icon: BedDouble,
    mission: "Réserve une chambre pour deux nuits et demande si le petit-déjeuner est compris.",
    steps: [{ id: "room", label: "Réserver une chambre" }, { id: "nights", label: "Pour deux nuits" }, { id: "breakfast", label: "Le petit-déjeuner" }],
    opening: {
      en: "Good afternoon, welcome to the Riverside Hotel. How can I help you?",
      fr: "Bonjour, bienvenue à l'hôtel du Parc. Que puis-je faire pour vous ?",
    },
    starters: {
      en: ["I would like a room for two nights.", "Is the breakfast include?"],
      fr: ["Je voudrais une chambre pour deux nuits.", "Le petit-déjeuner est compris ?"],
    },
  },
  {
    id: "doctor",
    title: "Chez le médecin",
    icon: Stethoscope,
    mission: "Décris tes symptômes et demande comment prendre le médicament.",
    steps: [{ id: "symptoms", label: "Tes symptômes" }, { id: "medicine", label: "Prendre le médicament" }],
    opening: {
      en: "Hello, please have a seat. What brings you here today?",
      fr: "Bonjour, asseyez-vous. Qu'est-ce qui vous amène aujourd'hui ?",
    },
    starters: {
      en: ["I have a headache since two days.", "My throat hurts and I am tired."],
      fr: ["J'ai mal à la tête depuis deux jours.", "J'ai mal à la gorge et je suis fatigué."],
    },
  },
  {
    id: "shopping",
    title: "Dans un magasin",
    icon: Shirt,
    mission: "Trouve un pull à ta taille, demande le prix et paie.",
    steps: [{ id: "jumper", label: "Un pull à ta taille" }, { id: "price", label: "Le prix" }, { id: "pay", label: "Payer" }],
    opening: {
      en: "Hi there! Are you looking for anything in particular?",
      fr: "Bonjour ! Vous cherchez quelque chose en particulier ?",
    },
    starters: {
      en: ["Yes, I search a jumper in medium.", "How much is this one?"],
      fr: ["Oui, je cherche un pull en taille M.", "Combien coûte celui-ci ?"],
    },
  },
  {
    id: "directions",
    title: "Demander son chemin",
    icon: Signpost,
    mission: "Demande le chemin de la gare et vérifie que tu as bien compris.",
    steps: [{ id: "ask", label: "Le chemin de la gare" }, { id: "check", label: "Vérifier que tu as compris" }],
    opening: {
      en: "Hi! You look a bit lost. Can I help you?",
      fr: "Bonjour ! Vous avez l'air perdu. Je peux vous aider ?",
    },
    starters: {
      en: ["Yes please, where is the train station?", "Excuse me, how I go to the station?"],
      fr: ["Oui, où est la gare, s'il vous plaît ?", "Excusez-moi, comment je vais à la gare ?"],
    },
  },
  {
    id: "neighbour",
    title: "Nouveau voisin",
    icon: House,
    mission: "Fais connaissance avec ton voisin et propose une activité à faire ensemble.",
    steps: [{ id: "intro", label: "Te présenter" }, { id: "ask", label: "Une question à ton voisin" }, { id: "activity", label: "Proposer une activité" }],
    opening: {
      en: "Oh, hello! I've just moved in next door. I'm Alex. Nice to meet you!",
      fr: "Oh, bonjour ! Je viens d'emménager à côté. Moi, c'est Alex. Enchanté !",
    },
    starters: {
      en: ["Nice to meet you! I live here since two years.", "Welcome! Do you like the neighbourhood?"],
      fr: ["Enchanté ! J'habite ici depuis deux ans.", "Bienvenue ! Le quartier vous plaît ?"],
    },
  },
];

export function getScenario(id: ScenarioId | undefined): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
}

/** Étapes déjà réussies : celles du dernier message de Causette qui en donne la liste. */
export function missionDone(messages: { mission?: string[] }[]): string[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].mission) return messages[i].mission!;
  }
  return [];
}

/** Vrai quand toutes les étapes de la mission sont réussies (jamais en discussion libre). */
export function missionComplete(scenario: Scenario, done: string[]): boolean {
  return !!scenario.steps?.length && scenario.steps.every((st) => done.includes(st.id));
}
