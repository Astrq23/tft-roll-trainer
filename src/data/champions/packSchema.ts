import { z } from "zod";
import type { ChampionPack } from "../../domain/game/types";

// The site's Content-Security-Policy forbids eval: don't let Zod probe for it.
z.config({ jitless: true });

// Validation for user-supplied champion packs (NFR-10: validate imported data).
// Supports pack v1 (champions + traitColors) and v2 (adds trait definitions and
// per-season ruleset overrides). See docs/pack-format.md.
// The user is responsible for having the rights to any names/images they import.

const url = z
  .string()
  .max(2048)
  .refine((u) => /^(https?:\/\/|data:image\/|\/|\.\/)/.test(u), "URL must be http(s), data:image or a relative path");

/** A plain CSS colour (hex, rgb()/hsl() or a named colour), nothing else. */
const color = z
  .string()
  .max(32)
  .regex(/^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/]+\)|[a-z]{3,20})$/i, "color must be a hex, rgb()/hsl() or named CSS colour");

const championSchema = z.object({
  id: z.string().min(1).max(64).regex(/^[a-z0-9-_]+$/i, "id may only contain letters, digits, - and _"),
  name: z.string().min(1).max(64),
  cost: z.number().int().min(1).max(5),
  traits: z.array(z.string().min(1).max(40)).max(6).default([]),
  portraitUrl: url.optional(),
  splashUrl: url.optional(),
  splashLargeUrl: url.optional(),
  setId: z.string().max(64).default("custom"),
  isEnabled: z.boolean().default(true),
});

const traitSchema = z.object({
  name: z.string().min(1).max(40),
  color: color.optional(),
  iconUrl: url.optional(),
  breakpoints: z.array(z.number().int().min(1).max(20)).max(8).optional(),
});

const levels = z.record(z.string().regex(/^\d+$/), z.number());

const rulesetOverridesSchema = z
  .object({
    shopOdds: z.record(z.string().regex(/^\d+$/), z.array(z.number().min(0).max(100)).length(5)).optional(),
    poolSizeByCost: levels.optional(),
    rollCost: z.number().int().min(0).max(20).optional(),
    xpCost: z.number().int().min(0).max(20).optional(),
    xpPerPurchase: z.number().int().min(1).max(20).optional(),
    xpToNext: levels.optional(),
    benchSize: z.number().int().min(1).max(12).optional(),
    maxLevel: z.number().int().min(1).max(12).optional(),
    boardCapacityByLevel: levels.optional(),
  })
  .superRefine((r, ctx) => {
    for (const [lvl, odds] of Object.entries(r.shopOdds ?? {})) {
      const sum = odds.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 0.5) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["shopOdds", lvl], message: `Level ${lvl} odds sum to ${sum}, must be 100` });
    }
  });

export const packSchema = z
  .object({
    format: z.literal("roll-trainer-pack").optional(),
    formatVersion: z.number().int().min(1).max(2).optional(),
    id: z.string().min(1).max(64).regex(/^[a-z0-9-_]+$/i, "id may only contain letters, digits, - and _"),
    name: z.string().min(1).max(120),
    version: z.string().max(32).default("1.0.0"),
    champions: z.array(championSchema).min(5).max(200),
    traitColors: z.record(z.string(), color).optional(),
    traits: z.array(traitSchema).max(80).optional(),
    rulesetOverrides: rulesetOverridesSchema.optional(),
  })
  .superRefine((pack, ctx) => {
    const ids = new Set<string>();
    for (const c of pack.champions) {
      if (ids.has(c.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Duplicate id: ${c.id}` });
      ids.add(c.id);
    }
    if (pack.traits) {
      const known = new Set(pack.traits.map((t) => t.name));
      for (const c of pack.champions)
        for (const t of c.traits)
          if (!known.has(t)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${c.id}: trait "${t}" is not declared in traits` });
    }
    const pool = pack.rulesetOverrides?.poolSizeByCost;
    for (const c of pack.champions) {
      if (pool && pool[c.cost] == null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `poolSizeByCost is missing cost ${c.cost}` });
    }
  });

export function parsePack(json: unknown): { ok: true; pack: ChampionPack } | { ok: false; errors: string[] } {
  const res = packSchema.safeParse(json);
  if (!res.success) {
    return {
      ok: false,
      errors: res.error.issues.slice(0, 10).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const { format: _f, formatVersion: _v, ...data } = res.data;
  const pack = data as ChampionPack;
  // Derive UI lookups from v2 trait definitions (explicit traitColors still win).
  if (pack.traits) {
    pack.traitColors = { ...Object.fromEntries(pack.traits.filter((t) => t.color).map((t) => [t.name, t.color!])), ...pack.traitColors };
    pack.traitIcons = Object.fromEntries(pack.traits.filter((t) => t.iconUrl).map((t) => [t.name, t.iconUrl!]));
  }
  return { ok: true, pack };
}
