#!/usr/bin/env node
// Build a Roll Trainer champion pack (format v2) from a folder you prepare yourself:
//
//   <input>/pack.json        { "id", "name", "version", "rulesetOverrides"? }   (metadata)
//   <input>/champions.csv    id,name,cost,traits,portrait[,splash][,enabled]
//                            traits separated by ";"  — portrait = file in images/ or a URL
//   <input>/traits.csv       name,color,icon,breakpoints   (optional; breakpoints "2;4;6")
//   <input>/images/...       portrait / trait icon files (png, jpg, webp)
//
// Output: public/packs/<id>/pack.json + copied images, referenced as /packs/<id>/...
// Usage: node scripts/build-pack.mjs <input-folder> [--out public/packs]
//
// Only package names and images you have the right to use.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
const input = args.find((a) => !a.startsWith("--"));
const outRoot = args.includes("--out") ? args[args.indexOf("--out") + 1] : "public/packs";
if (!input) {
  console.error("Usage: node scripts/build-pack.mjs <input-folder> [--out public/packs]");
  process.exit(1);
}

const IMG_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"]);
const errors = [];
const warn = [];

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, commas/newlines in quotes). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (ch === '"') q = false;
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") row.push(field), (field = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += ch;
  }
  if (field || row.length) row.push(field), rows.push(row);
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""));
  const [header, ...body] = nonEmpty;
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase().replace(/^\uFEFF/, ""));
  return body.map((r, i) => ({ __line: i + 2, ...Object.fromEntries(keys.map((k, j) => [k, (r[j] ?? "").trim()])) }));
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    errors.push(`${path}: ${e.message}`);
    return {};
  }
}

const inDir = resolve(input);
const meta = readJson(join(inDir, "pack.json"));
const id = String(meta.id ?? "").trim();
if (!/^[a-z0-9-_]+$/i.test(id)) errors.push(`pack.json: "id" bắt buộc, chỉ gồm chữ, số, - và _`);
if (!meta.name) errors.push(`pack.json: thiếu "name"`);
const outDir = join(outRoot, id || "invalid");
const publicBase = `/packs/${id}`;

let sharp = null;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.warn("sharp not installed: images are copied as-is (run `npm i -D sharp` to convert them to WebP).");
}
const conversions = [];
const written = new Set();
const WEBP_SETTINGS = "webp-q82-aq90";

/** Resolve a CSV image reference: URL → kept; local file → copied into the output folder.
 * `opts.width` re-encodes a smaller copy (never enlarged), e.g. the shop-card size of a splash. */
function asset(ref, where, opts = {}) {
  if (!ref) return undefined;
  if (/^https?:\/\//.test(ref)) return ref;
  if (ref.includes("..")) {
    errors.push(`${where}: đường dẫn ảnh không hợp lệ (${ref})`);
    return undefined;
  }
  const src = join(inDir, "images", ref);
  if (!existsSync(src)) {
    errors.push(`${where}: không thấy ảnh images/${ref}`);
    return undefined;
  }
  if (!IMG_EXT.has(extname(src).toLowerCase())) {
    errors.push(`${where}: định dạng ảnh không hỗ trợ (${extname(src)})`);
    return undefined;
  }
  let name = ref.replace(/[\\/]+/g, "__").replace(/[^a-z0-9._-]+/gi, "_");
  // Content hash in the file name: browsers/CDN can cache images forever, and a changed image
  // gets a new URL automatically.
  const tag = opts.width ? `w${opts.width}` : "";
  const settings = opts.width ? `webp-w${opts.width}-q${opts.quality ?? 82}` : WEBP_SETTINGS;
  const hash = createHash("sha1").update(readFileSync(src)).update(settings).digest("hex").slice(0, 8);
  name = name.replace(/(\.[a-z0-9]+)$/i, `${tag ? "." + tag : ""}.${hash}$1`);
  mkdirSync(join(outDir, "img"), { recursive: true });
  // Raster images are re-encoded to WebP (much smaller → faster shop refreshes). Needs `sharp`.
  if (sharp && (/\.(png|jpe?g)$/i.test(name) || (opts.width && /\.webp$/i.test(name)))) {
    name = name.replace(/\.(png|jpe?g|webp)$/i, ".webp");
    if (!written.has(name)) {
      written.add(name);
      let img = sharp(src);
      if (opts.width) img = img.resize({ width: opts.width, withoutEnlargement: true });
      conversions.push(img.webp({ quality: opts.quality ?? 82, alphaQuality: 90, effort: 5 }).toFile(join(outDir, "img", name)));
    }
  } else {
    copyFileSync(src, join(outDir, "img", name));
  }
  return `${publicBase}/img/${name}`;
}

// Traits
const traitsCsv = join(inDir, "traits.csv");
const traits = existsSync(traitsCsv)
  ? parseCsv(readFileSync(traitsCsv, "utf8")).map((r) => {
      const where = `traits.csv:${r.__line}`;
      if (!r.name) errors.push(`${where}: thiếu name`);
      const bp = r.breakpoints ? r.breakpoints.split(";").map((x) => Number(x.trim())).filter(Number.isFinite) : undefined;
      return {
        name: r.name,
        ...(r.color ? { color: r.color } : {}),
        ...(r.icon ? { iconUrl: asset(r.icon, where) } : {}),
        ...(bp?.length ? { breakpoints: bp } : {}),
      };
    })
  : undefined;

// Champions
const champsCsv = join(inDir, "champions.csv");
if (!existsSync(champsCsv)) errors.push("thiếu champions.csv");
const seen = new Set();
const champions = existsSync(champsCsv)
  ? parseCsv(readFileSync(champsCsv, "utf8")).map((r) => {
      const where = `champions.csv:${r.__line}`;
      const cid = (r.id || r.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (!cid) errors.push(`${where}: thiếu id/name`);
      if (seen.has(cid)) errors.push(`${where}: trùng id ${cid}`);
      seen.add(cid);
      const cost = Number(r.cost);
      if (!Number.isInteger(cost) || cost < 1 || cost > 5) errors.push(`${where}: cost phải là 1–5`);
      const ts = (r.traits || "").split(";").map((t) => t.trim()).filter(Boolean);
      if (traits) for (const t of ts) if (!traits.some((x) => x.name === t)) errors.push(`${where}: tộc/hệ "${t}" chưa có trong traits.csv`);
      if (!r.portrait) warn.push(`${where}: ${r.name} chưa có portrait (app sẽ dùng ảnh tạo tự động)`);
      return {
        id: cid,
        name: r.name || cid,
        cost,
        traits: ts,
        ...(r.portrait ? { portraitUrl: asset(r.portrait, where) } : {}),
        // Shop cards are small: they get a 512px copy (preloaded for every champion). The full-size
        // art is only used for the few large cards on the home screen, loaded on demand.
        ...(r.splash ? { splashUrl: asset(r.splash, where, { width: 512, quality: 80 }), splashLargeUrl: asset(r.splash, where) } : {}),
        setId: meta.setId ?? id,
        isEnabled: r.enabled ? !/^(0|false|no)$/i.test(r.enabled) : true,
      };
    })
  : [];
if (champions.length < 5) errors.push(`cần ít nhất 5 tướng (đang có ${champions.length})`);

for (const w of warn) console.warn("⚠", w);
if (errors.length) {
  for (const e of errors) console.error("✗", e);
  console.error(`\n${errors.length} lỗi — chưa ghi pack.`);
  process.exit(1);
}

const pack = {
  format: "roll-trainer-pack",
  formatVersion: 2,
  id,
  name: meta.name,
  version: meta.version ?? "1.0.0",
  ...(traits ? { traits } : {}),
  ...(meta.rulesetOverrides ? { rulesetOverrides: meta.rulesetOverrides } : {}),
  champions,
};
await Promise.all(conversions);
// Drop images from earlier builds that this pack no longer references (e.g. old PNGs after WebP).
const used = new Set(
  [...champions.flatMap((c) => [c.portraitUrl, c.splashUrl, c.splashLargeUrl]), ...(traits ?? []).map((t) => t.iconUrl)]
    .filter((u) => u && u.startsWith(`${publicBase}/img/`))
    .map((u) => u.slice(`${publicBase}/img/`.length)),
);
if (existsSync(join(outDir, "img"))) {
  for (const f of readdirSync(join(outDir, "img"))) if (!used.has(f)) rmSync(join(outDir, "img", f));
}
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "pack.json"), JSON.stringify(pack, null, 2) + "\n");
// Keep an index of built packs so the app can load them automatically.
const indexPath = join(outRoot, "index.json");
let index = [];
try {
  index = JSON.parse(readFileSync(indexPath, "utf8"));
} catch {
  /* first pack */
}
if (!Array.isArray(index)) index = [];
if (!index.includes(id)) index.push(id);
writeFileSync(indexPath, JSON.stringify(index, null, 2) + "\n");
const byCost = champions.reduce((m, c) => ((m[c.cost] = (m[c.cost] ?? 0) + 1), m), {});
console.log(`✓ ${join(outDir, "pack.json")}`);
console.log(`  ${champions.length} tướng (theo cost: ${JSON.stringify(byCost)}), ${traits?.length ?? 0} tộc/hệ`);
