export const AGE_LABEL: Record<string, string> = { kids: "Infantil", juniors: "Juvenil", adults: "Adulto", all: "Todas as idades" };
export const LEVEL_LABEL: Record<string, string> = { beginner: "Iniciante", intermediate: "Intermediário", advanced: "Avançado", all: "Todos os níveis" };
export const EVENT_TYPE_LABEL: Record<string, string> = {
  seminar: "Seminário", competition: "Competição", graduation: "Graduação", special_class: "Aula especial",
  open_mat: "Treino aberto", camp: "Acampamento", workshop: "Workshop", party: "Festa", other: "Outro",
};

/** Weekdays in display order (Monday first); v = JS/Postgres day-of-week (0 = Sunday). */
export const WEEKDAY_OPTIONS = [
  { v: 1, l: "Segunda" }, { v: 2, l: "Terça" }, { v: 3, l: "Quarta" }, { v: 4, l: "Quinta" },
  { v: 5, l: "Sexta" }, { v: 6, l: "Sábado" }, { v: 0, l: "Domingo" },
];
