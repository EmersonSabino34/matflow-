import type { Database } from "@/lib/supabase/database.types";

export type ConsentType = Database["public"]["Enums"]["consent_type"];

export const CONSENT_LABELS: Record<ConsentType, { title: string; description: string }> = {
  image: { title: "Uso de imagem", description: "Fotos e vídeos em perfis, comunidade e materiais da academia." },
  arena_display: { title: "Exibição no telão", description: "Nome e conquistas no MATFLOW Arena (aniversários, graduações)." },
  community: { title: "Visibilidade na comunidade", description: "Aparecer para outros membros (aniversários, graduações)." },
  ai_processing: { title: "Avatares com IA", description: "Uso da foto para gerar avatares no MATFLOW Heroes." },
  communication: { title: "Comunicações", description: "Receber comunicados por e-mail, SMS ou WhatsApp." },
  event_participation: { title: "Participação em eventos", description: "Inscrição e participação em eventos e competições." },
};

export const CONSENT_ORDER: ConsentType[] = ["image", "arena_display", "community", "communication", "event_participation", "ai_processing"];
