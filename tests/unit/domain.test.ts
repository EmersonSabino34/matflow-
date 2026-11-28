import { describe, expect, it } from "vitest";
import { RANK_TEMPLATES, rankRowsFor, type ModalityKind } from "@/lib/domain/ranks";
import { parseCheckinToken } from "@/lib/domain/checkin";
import { safeNextPath, slugify, SLUG_PATTERN, initials } from "@/lib/utils";
import { dbErrorMessage, formObject, fromZod } from "@/lib/actions";
import { z } from "zod";

describe("rank templates", () => {
  const kinds = Object.keys(RANK_TEMPLATES) as ModalityKind[];

  it.each(kinds)("%s has valid colours and unique positions per audience", (kind) => {
    const rows = rankRowsFor(kind, "a", "m");
    expect(rows.length).toBeGreaterThan(0);
    const keys = rows.map((r) => `${r.audience}:${r.position}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of rows) {
      expect(r.color_primary).toMatch(/^#[0-9A-Fa-f]{6}$/);
      if (r.color_secondary) expect(r.color_secondary).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(r.max_degrees).toBeGreaterThanOrEqual(0);
      expect(r.max_degrees).toBeLessThanOrEqual(10);
    }
  });

  it("BJJ includes the adult belt order and kids belts", () => {
    const rows = rankRowsFor("bjj", "a", "m");
    const adult = rows.filter((r) => r.audience === "adult").sort((a, b) => a.position - b.position).map((r) => r.name);
    expect(adult.slice(0, 5)).toEqual(["Branca", "Azul", "Roxa", "Marrom", "Preta"]);
    expect(rows.filter((r) => r.audience === "kids")).toHaveLength(13);
  });
});

describe("check-in token shape", () => {
  const id = "3f1c2a8e-4b5d-4c6e-9f70-1a2b3c4d5e6f";
  it("accepts well-formed tokens", () => {
    expect(parseCheckinToken(`v1.s.${id}.59012345.${"a".repeat(32)}`)).toEqual({ kind: "s", ref: id, window: 59012345 });
    expect(parseCheckinToken(`v1.a.${id}.0.${"0f".repeat(16)}`)?.window).toBe(0);
  });
  it.each([
    "",
    "v2.s.x.1.y",
    `v1.x.${id}.1.${"a".repeat(32)}`,
    `v1.s.not-a-uuid.1.${"a".repeat(32)}`,
    `v1.s.${id}.abc.${"a".repeat(32)}`,
    `v1.s.${id}.1.${"g".repeat(32)}`,
    `v1.s.${id}.1.${"a".repeat(31)}`,
  ])("rejects %s", (t) => {
    expect(parseCheckinToken(t)).toBeNull();
  });
});

describe("utils", () => {
  it("slugifies names into valid academy slugs", () => {
    const s = slugify("Équipe Fluxo — Jiu-Jitsu São Paulo!");
    expect(s).toBe("equipe-fluxo-jiu-jitsu-sao-paulo");
    expect(SLUG_PATTERN.test(s)).toBe(true);
    expect(slugify("a".repeat(80)).length).toBeLessThanOrEqual(48);
  });

  it("blocks open redirects", () => {
    expect(safeNextPath("/a/x/students")).toBe("/a/x/students");
    expect(safeNextPath("https://evil.com")).toBe("/app");
    expect(safeNextPath("//evil.com")).toBe("/app");
    expect(safeNextPath("/\\evil.com")).toBe("/app");
    expect(safeNextPath(undefined, "/onboarding")).toBe("/onboarding");
  });

  it("builds initials", () => {
    expect(initials("Maria da Silva Santos")).toBe("MS");
    expect(initials("  ")).toBe("?");
    expect(initials("Carla [DEMO]")).toBe("C");
    expect(initials("Ágata Ñúñez")).toBe("ÁÑ");
  });
});

describe("action helpers", () => {
  it("maps DB error codes to friendly messages", () => {
    expect(dbErrorMessage({ message: 'new row violates... "plan_limit_students"' })).toMatch(/Limite de alunos/);
    expect(dbErrorMessage({ message: "x", code: "42501", details: "", hint: "", name: "PostgrestError" })).toMatch(/permissão/);
  });

  it("collects zod field errors", () => {
    const r = z.object({ email: z.email("bad") }).safeParse({ email: "x" });
    expect(r.success).toBe(false);
    const state = fromZod(r.error!);
    expect(state.status === "error" && state.fieldErrors?.email).toEqual(["bad"]);
  });

  it("normalises FormData (trims, empty -> undefined, repeated keys -> array)", () => {
    const fd = new FormData();
    fd.append("name", "  Ana ");
    fd.append("empty", "");
    fd.append("roles", "student");
    fd.append("roles", "guardian");
    expect(formObject(fd)).toEqual({ name: "Ana", empty: undefined, roles: ["student", "guardian"] });
  });
});
