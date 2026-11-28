/**
 * Starting rank systems per modality. They are *templates*: the academy can
 * edit names, colours, degrees and requirements afterwards. Requirements are
 * left empty on purpose — the technical decision belongs to the instructor.
 */
export type ModalityKind = "bjj" | "judo" | "karate" | "taekwondo" | "mma" | "muay_thai" | "boxing" | "wrestling" | "other";

export interface RankTemplate {
  name: string;
  audience: "adult" | "kids" | "all";
  color_primary: string;
  color_secondary?: string;
  bar_color?: string;
  max_degrees: number;
  min_age?: number;
  max_age?: number;
}

const BAR_BLACK = "#111111";
const BAR_RED = "#C8102E";

const C = {
  white: "#F4F4F2",
  grey: "#8C8F94",
  yellow: "#F4C430",
  orange: "#F28C28",
  green: "#2E8B57",
  blue: "#1F4FBF",
  purple: "#6A2C91",
  brown: "#6B3E26",
  black: "#141414",
  red: "#C8102E",
};

function kidsBjj(): RankTemplate[] {
  const pairs: Array<[string, string, string?]> = [
    ["Branca", C.white],
    ["Cinza e branca", C.grey, C.white],
    ["Cinza", C.grey],
    ["Cinza e preta", C.grey, C.black],
    ["Amarela e branca", C.yellow, C.white],
    ["Amarela", C.yellow],
    ["Amarela e preta", C.yellow, C.black],
    ["Laranja e branca", C.orange, C.white],
    ["Laranja", C.orange],
    ["Laranja e preta", C.orange, C.black],
    ["Verde e branca", C.green, C.white],
    ["Verde", C.green],
    ["Verde e preta", C.green, C.black],
  ];
  return pairs.map(([name, primary, secondary]) => ({
    name,
    audience: "kids",
    color_primary: primary,
    color_secondary: secondary,
    bar_color: BAR_BLACK,
    max_degrees: 4,
    max_age: 15,
  }));
}

export const RANK_TEMPLATES: Record<ModalityKind, { label: string; ranks: RankTemplate[] }> = {
  bjj: {
    label: "Jiu-Jitsu brasileiro (adulto + infantil)",
    ranks: [
      { name: "Branca", audience: "adult", color_primary: C.white, bar_color: BAR_BLACK, max_degrees: 4 },
      { name: "Azul", audience: "adult", color_primary: C.blue, bar_color: BAR_BLACK, max_degrees: 4, min_age: 16 },
      { name: "Roxa", audience: "adult", color_primary: C.purple, bar_color: BAR_BLACK, max_degrees: 4, min_age: 16 },
      { name: "Marrom", audience: "adult", color_primary: C.brown, bar_color: BAR_BLACK, max_degrees: 4, min_age: 18 },
      { name: "Preta", audience: "adult", color_primary: C.black, bar_color: BAR_RED, max_degrees: 6, min_age: 19 },
      { name: "Coral (vermelha e preta)", audience: "adult", color_primary: C.red, color_secondary: C.black, max_degrees: 0 },
      { name: "Vermelha e branca", audience: "adult", color_primary: C.red, color_secondary: C.white, max_degrees: 0 },
      { name: "Vermelha", audience: "adult", color_primary: C.red, max_degrees: 1 },
      ...kidsBjj(),
    ],
  },
  judo: {
    label: "Judô (kyu)",
    ranks: [
      ["Branca", C.white], ["Cinza", C.grey], ["Azul", C.blue], ["Amarela", C.yellow], ["Laranja", C.orange],
      ["Verde", C.green], ["Roxa", C.purple], ["Marrom", C.brown], ["Preta", C.black],
    ].map(([name, color]) => ({ name, audience: "all" as const, color_primary: color, max_degrees: name === "Preta" ? 10 : 0 })),
  },
  karate: {
    label: "Karatê (modelo genérico — ajuste ao seu estilo)",
    ranks: [
      ["Branca", C.white], ["Amarela", C.yellow], ["Vermelha", C.red], ["Laranja", C.orange], ["Verde", C.green],
      ["Roxa", C.purple], ["Marrom", C.brown], ["Preta", C.black],
    ].map(([name, color]) => ({ name, audience: "all" as const, color_primary: color, max_degrees: name === "Preta" ? 10 : 0 })),
  },
  taekwondo: {
    label: "Taekwondo (gub/dan — modelo genérico)",
    ranks: [
      ["Branca", C.white], ["Amarela", C.yellow], ["Verde", C.green], ["Azul", C.blue], ["Vermelha", C.red], ["Preta", C.black],
    ].map(([name, color]) => ({ name, audience: "all" as const, color_primary: color, max_degrees: name === "Preta" ? 9 : 0 })),
  },
  muay_thai: { label: "Muay Thai (níveis)", ranks: levels() },
  mma: { label: "MMA (níveis)", ranks: levels() },
  boxing: { label: "Boxe (níveis)", ranks: levels() },
  wrestling: { label: "Wrestling (níveis)", ranks: levels() },
  other: { label: "Outra (níveis)", ranks: levels() },
};

function levels(): RankTemplate[] {
  return [
    { name: "Iniciante", audience: "all", color_primary: "#9AA3B2", max_degrees: 0 },
    { name: "Intermediário", audience: "all", color_primary: "#3355FF", max_degrees: 0 },
    { name: "Avançado", audience: "all", color_primary: "#6A2C91", max_degrees: 0 },
    { name: "Competidor", audience: "all", color_primary: "#F2B33D", max_degrees: 0 },
  ];
}

export const MODALITY_LABELS: Record<ModalityKind, string> = {
  bjj: "Jiu-Jitsu",
  judo: "Judô",
  karate: "Karatê",
  taekwondo: "Taekwondo",
  mma: "MMA",
  muay_thai: "Muay Thai",
  boxing: "Boxe",
  wrestling: "Wrestling",
  other: "Outra",
};

/** Rows ready to insert into public.ranks, positions per audience starting at 0. */
export function rankRowsFor(kind: ModalityKind, academyId: string, modalityId: string) {
  const counters: Record<string, number> = {};
  return RANK_TEMPLATES[kind].ranks.map((r) => {
    const position = (counters[r.audience] = (counters[r.audience] ?? -1) + 1);
    return {
      academy_id: academyId,
      modality_id: modalityId,
      name: r.name,
      audience: r.audience,
      color_primary: r.color_primary,
      color_secondary: r.color_secondary ?? null,
      bar_color: r.bar_color ?? null,
      position,
      max_degrees: r.max_degrees,
      min_age: r.min_age ?? null,
      max_age: r.max_age ?? null,
    };
  });
}
