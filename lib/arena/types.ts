/** Wire format between the Arena feed API and the TV player. */
export type ArenaSlide =
  | { id: string; kind: "welcome"; duration: number; data: { title: string; message: string | null; coverUrl: string | null } }
  | { id: string; kind: "schedule_today"; duration: number; data: { dateLabel: string; sessions: Array<{ name: string; time: string; color: string; status: string; instructor: string | null }> } }
  | { id: string; kind: "birthdays"; duration: number; data: { people: Array<{ name: string; photoUrl: string | null; isToday: boolean; dateLabel: string }> } }
  | {
      id: string;
      kind: "recent_graduations";
      duration: number;
      data: { items: Array<{ name: string; photoUrl: string | null; rank: string; degree: number; colors: { primary: string; secondary: string | null; bar: string | null }; modality: string; dateLabel: string }> };
    }
  | { id: string; kind: "events"; duration: number; data: { items: Array<{ title: string; dateLabel: string; location: string | null; type: string }> } }
  | { id: string; kind: "announcement"; duration: number; data: { title: string; body: string } }
  | { id: string; kind: "community_photos"; duration: number; data: { photos: string[] } }
  | { id: string; kind: "checkin_qr"; duration: number; data: { url: string } };

export interface ArenaFeed {
  academy: { name: string; logoUrl: string | null; primary: string; accent: string };
  display: { id: string; name: string; effects: boolean };
  slides: ArenaSlide[];
  generatedAt: string;
}

export interface ArenaHeartbeat {
  commandSeq: number;
  command: { type: string; index?: number } | null;
  effects: boolean;
}
