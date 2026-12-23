#!/usr/bin/env node
// Create/refresh champions.csv and traits.csv from the image files in <folder>/images.
//   images/<Name>.png            → champion row (portrait)
//   images/<Name>_Splash.png     → same champion's wide card art (splash)
//   images/traits/<Trait>.png    → trait row (icon)
// Existing rows are kept (cost, traits, colors… you already typed are not overwritten);
// only new images add new rows. Cost/traits stay blank for you to fill in.
// Usage: node scripts/scan-pack.mjs <folder>

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";

const dir = process.argv[2] && resolve(process.argv[2]);
if (!dir || !existsSync(join(dir, "images"))) {
  console.error("Usage: node scripts/scan-pack.mjs <folder>   (folder must contain images/)");
  process.exit(1);
}
const IMG = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const list = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).filter((f) => f.isFile() && IMG.has(extname(f.name).toLowerCase())).map((f) => f.name).sort() : []);

/** "DA_AkaliKDA19" → "Akali KDA", "DA_19_Ahri" → "Ahri", "Lee_Sin" → "Lee Sin" */
function prettyName(file) {
  let s = file.replace(/\.[^.]+$/, "");
  s = s.replace(/^[A-Z]{1,4}_/, ""); // short prefix like DA_
  s = s.replace(/^\d+_/, "").replace(/_?\d+$/, "").replace(/(\D)\d+(?=_|$)/g, "$1");
  s = s.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim();
  return s || file;
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function readCsv(path) {
  if (!existsSync(path)) return { header: null, rows: [] };
  const lines = readFileSync(path, "utf8").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { header: null, rows: [] };
  const split = (l) => {
    const out = [];
    let f = "", q = false;
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (q) c === '"' && l[i + 1] === '"' ? ((f += '"'), i++) : c === '"' ? (q = false) : (f += c);
      else c === '"' ? (q = true) : c === "," ? (out.push(f), (f = "")) : (f += c);
    }
    out.push(f);
    return out;
  };
  const header = split(lines[0]).map((h) => h.trim().toLowerCase());
  return { header, rows: lines.slice(1).map((l) => Object.fromEntries(split(l).map((v, i) => [header[i], v]))) };
}
const esc = (v = "") => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const writeCsv = (path, cols, rows) => writeFileSync(path, [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n");

// Champions
const files = list(join(dir, "images"));
const splashFor = new Map(files.filter((f) => /_splash\./i.test(f)).map((f) => [f.replace(/_splash(\.[^.]+)$/i, "$1").toLowerCase(), f]));
const portraits = files.filter((f) => !/_splash\./i.test(f));
const champPath = join(dir, "champions.csv");
const existing = readCsv(champPath).rows;
const byPortrait = new Map(existing.map((r) => [(r.portrait || "").toLowerCase(), r]));
const usedIds = new Set(existing.map((r) => r.id));
let added = 0;
for (const f of portraits) {
  const row = byPortrait.get(f.toLowerCase());
  if (row) {
    if (!row.splash && splashFor.get(f.toLowerCase())) row.splash = splashFor.get(f.toLowerCase());
    continue;
  }
  const name = prettyName(f);
  let id = slug(name) || slug(f);
  for (let n = 2; usedIds.has(id); n++) id = `${slug(name)}-${n}`;
  usedIds.add(id);
  existing.push({ id, name, cost: "", traits: "", portrait: f, splash: splashFor.get(f.toLowerCase()) ?? "", enabled: "" });
  added++;
}
writeCsv(champPath, ["id", "name", "cost", "traits", "portrait", "splash", "enabled"], existing);

// Traits
const traitFiles = list(join(dir, "images", "traits"));
const traitPath = join(dir, "traits.csv");
const traits = readCsv(traitPath).rows;
const traitIcons = new Set(traits.map((r) => r.icon));
let tAdded = 0;
for (const f of traitFiles) {
  const icon = `traits/${f}`;
  if (traitIcons.has(icon)) continue;
  traits.push({ name: prettyName(f.replace(/_UniqueTrait/i, "")), color: "", icon, breakpoints: "" });
  tAdded++;
}
writeCsv(traitPath, ["name", "color", "icon", "breakpoints"], traits);

const missing = existing.filter((r) => !r.cost).length;
console.log(`✓ champions.csv: ${existing.length} dòng (+${added} mới) · traits.csv: ${traits.length} dòng (+${tAdded} mới)`);
if (missing) console.log(`  Còn ${missing} tướng chưa có cost. Điền cost (1–5) và traits (cách nhau bằng ;), xóa dòng không dùng, rồi chạy: npm run pack -- ${process.argv[2]}`);
