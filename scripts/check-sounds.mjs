// Checks that every file in public/sounds/ is real audio (not an HTML error page or empty file)
// and that its name matches a sound slot. Usage: npm run sounds:check
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, basename } from "node:path";

const DIR = "public/sounds";
const SLOTS = ["roll", "buy", "sell", "buy_xp", "level_up", "target_seen", "error", "countdown", "go", "time_warning", "end", "drag", "drop", "hover", "click"];

function sniff(buf) {
  const head = buf.subarray(0, 12).toString("latin1");
  if (head.startsWith("OggS")) return "ogg";
  if (head.startsWith("ID3") || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) return "mp3";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WAVE") return "wav";
  if (head.slice(4, 8) === "ftyp") return "m4a";
  if (/^\s*</.test(head)) return "html";
  return null;
}

let files = [];
try {
  files = readdirSync(DIR).filter((f) => !f.startsWith(".") && f !== "README.md");
} catch {
  console.log(`${DIR}/ does not exist: no custom sounds, built-in sounds are used.`);
  process.exit(0);
}
let bad = 0;
const seen = new Map();
for (const f of files) {
  const path = join(DIR, f);
  const ext = extname(f).slice(1).toLowerCase();
  const slot = basename(f, extname(f));
  const size = statSync(path).size;
  const kind = size ? sniff(readFileSync(path)) : null;
  const problems = [];
  if (!["mp3", "ogg", "wav", "m4a"].includes(ext)) problems.push(`unsupported extension .${ext}`);
  if (!SLOTS.includes(slot)) problems.push(`"${slot}" is not a slot (${SLOTS.join(", ")})`);
  if (!size) problems.push("empty file");
  else if (kind === "html") problems.push("HTML, not audio (error page?)");
  else if (!kind) problems.push("unknown format, not recognised as audio");
  else if (kind !== ext && !(kind === "m4a" && ext === "m4a")) problems.push(`content is ${kind} but extension is .${ext}`);
  if (seen.has(slot)) problems.push(`slot already provided by ${seen.get(slot)} (only the first one found is used)`);
  seen.set(slot, f);
  if (problems.length) bad++;
  console.log(`${problems.length ? "✗" : "✓"} ${f.padEnd(24)} ${(size / 1024).toFixed(1).padStart(7)} KB  ${problems.join("; ") || kind}`);
}
const missing = SLOTS.filter((s) => !seen.has(s));
console.log(`\n${files.length - bad}/${files.length} valid. Using built-in sound for: ${missing.join(", ") || "none"}`);
process.exit(bad ? 1 : 0);
