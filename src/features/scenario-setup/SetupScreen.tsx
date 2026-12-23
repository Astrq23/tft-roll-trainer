import { useMemo, useRef, useState } from "react";
import { requestLandscape } from "../../shared/device/landscape";
import { parsePack } from "../../data/champions/packSchema";
import { PREFERRED_PACK_ID } from "../../data/champions/bundled";
import { RULESETS, STANDARD_RULESET } from "../../data/rulesets/standard";
import type { Difficulty, ObjectiveType, ScenarioConfig } from "../../domain/game/types";
import { generateSeed } from "../../infrastructure/random/prng";
import { storage } from "../../infrastructure/persistence/storage";
import { Portrait } from "../../shared/components/Portrait";
import { SOUND_LABELS, SOUND_SLOTS, sound } from "../../shared/audio/sound";
import { useAudioSettings } from "../../shared/audio/useAudioSettings";
import { COST_COLORS } from "../../shared/utils/format";
import { useSession } from "../standard-game/store/sessionStore";
import { ARENA_THEME } from "../../theme/arena";

const DIFFICULTY: Record<Exclude<Difficulty, "CUSTOM">, Partial<ScenarioConfig>> = {
  EASY: { durationMs: 90_000, startingGold: 70, startingLevel: 7 },
  NORMAL: { durationMs: 60_000, startingGold: 50, startingLevel: 7 },
  HARD: { durationMs: 40_000, startingGold: 36, startingLevel: 8 },
};

const OBJECTIVES: { v: ObjectiveType; label: string; short: string }[] = [
  { v: "FIND", label: "Find 1 copy", short: "Find" },
  { v: "TWO_STAR", label: "Reach 2★", short: "2★" },
  { v: "THREE_STAR", label: "Reach 3★", short: "3★" },
  { v: "MULTIPLE", label: "Collect copies", short: "Copies" },
  { v: "GOLD_EFFICIENCY", label: "Gold efficiency", short: "Gold efficiency" },
];

export function defaultScenario(packId: string, firstTarget: string): ScenarioConfig {
  return {
    durationMs: 60_000,
    startingGold: 50,
    startingLevel: 7,
    targetChampionIds: [firstTarget],
    targetCopies: 3,
    objective: "TWO_STAR",
    difficulty: "NORMAL",
    buyXpEnabled: true,
    pauseEnabled: true,
    endOnObjective: true,
    unlimitedGold: true,
    rulesetId: STANDARD_RULESET.id,
    packId,
    seed: generateSeed(),
  };
}

type Errors = Partial<Record<keyof ScenarioConfig, string>>;

export function validateScenario(s: ScenarioConfig, champIds: Set<string>): Errors {
  const e: Errors = {};
  const rs = RULESETS[s.rulesetId] ?? STANDARD_RULESET;
  const sec = s.durationMs / 1000;
  if (!Number.isFinite(sec) || sec < 15 || sec > 300) e.durationMs = "Duration must be 15–300 seconds";
  if (!Number.isInteger(s.startingGold) || s.startingGold < 0) e.startingGold = "Must be a non-negative integer";
  if (s.goldCap != null && (!Number.isInteger(s.goldCap) || s.goldCap <= 0)) e.goldCap = "Must be a positive integer";
  else if (s.goldCap != null && s.goldCap < s.startingGold) e.goldCap = "Can't be below starting gold";
  if (!Number.isInteger(s.startingLevel) || s.startingLevel < rs.minLevel || s.startingLevel > rs.maxLevel)
    e.startingLevel = `Level ${rs.minLevel}–${rs.maxLevel}`;
  if (s.targetChampionIds.length < 1) e.targetChampionIds = "Pick at least 1 target";
  else if (s.targetChampionIds.some((id) => !champIds.has(id))) e.targetChampionIds = "Target is not in this pack";
  if (!Number.isInteger(s.targetCopies) || s.targetCopies < 1 || s.targetCopies > 9) e.targetCopies = "1–9 copies";
  if (s.maxRolls != null && (!Number.isInteger(s.maxRolls) || s.maxRolls < 1)) e.maxRolls = "Must be a positive integer";
  if (s.goldBudget != null && (!Number.isInteger(s.goldBudget) || s.goldBudget < rs.rollCost))
    e.goldBudget = `At least ${rs.rollCost}`;
  if (!Number.isInteger(s.seed) || s.seed < 0) e.seed = "Seed must be a non-negative integer";
  return e;
}

function Field({ label, error, children, hint, suffix }: { label: string; error?: string; children: React.ReactNode; hint?: string; suffix?: string }) {
  return (
    <label className={`field ${error ? "has-error" : ""}`}>
      <span className="f-label">{label}</span>
      <span className={`f-control ${suffix ? "with-suffix" : ""}`}>
        {children}
        {suffix && <span className="f-suffix">{suffix}</span>}
      </span>
      {hint && !error && <span className="f-hint">{hint}</span>}
      {error && <span className="f-error">{error}</span>}
    </label>
  );
}

export function SetupScreen() {
  const { packs, startSession, go, reloadPacks, lastScenario } = useSession();
  const [cfg, setCfg] = useState<ScenarioConfig>(() => {
    // Reuse the last scenario only if its pack still exists and is the current default choice.
    const preferred = packs.find((p) => p.id === PREFERRED_PACK_ID);
    const base =
      lastScenario && packs.some((p) => p.id === lastScenario.packId) && !(preferred && lastScenario.packId === "default")
        ? lastScenario
        : null;
    // Scenarios saved before "Unlimited gold" existed get the new default (on).
    return base ? { ...base, unlimitedGold: base.unlimitedGold ?? true, seed: generateSeed() } : defaultScenario(packs[0].id, packs[0].champions[24]?.id ?? packs[0].champions[0].id);
  });
  const [filter, setFilter] = useState("");
  const [costFilter, setCostFilter] = useState<number | null>(null);
  const [presets, setPresets] = useState(storage.loadPresets());
  const [presetName, setPresetName] = useState("");
  const [packMsg, setPackMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pack = packs.find((p) => p.id === cfg.packId) ?? packs[0];
  const champIds = useMemo(() => new Set(pack.champions.filter((c) => c.isEnabled).map((c) => c.id)), [pack]);
  const errors = validateScenario(cfg, champIds);
  const valid = Object.keys(errors).length === 0;
  const rs = RULESETS[cfg.rulesetId] ?? STANDARD_RULESET;

  const set = <K extends keyof ScenarioConfig>(k: K, v: ScenarioConfig[K], custom = true) =>
    setCfg((c) => ({ ...c, [k]: v, ...(custom && ["durationMs", "startingGold", "startingLevel"].includes(k) ? { difficulty: "CUSTOM" as Difficulty } : {}) }));

  const num = (v: string): number => (v.trim() === "" ? NaN : Number(v));
  const optNum = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));

  const toggleTarget = (id: string) =>
    setCfg((c) => ({
      ...c,
      targetChampionIds: c.targetChampionIds.includes(id) ? c.targetChampionIds.filter((x) => x !== id) : [...c.targetChampionIds, id].slice(0, 6),
    }));

  const visible = pack.champions
    .filter((c) => c.isEnabled)
    .filter((c) => (costFilter ? c.cost === costFilter : true))
    .filter((c) => c.name.toLowerCase().includes(filter.toLowerCase()) || c.traits.some((t) => t.toLowerCase().includes(filter.toLowerCase())))
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));

  const onImport = async (file: File) => {
    try {
      if (file.size > 2_000_000) throw new Error("File too large (max 2MB)");
      const json = JSON.parse(await file.text());
      const r = parsePack(json);
      if (!r.ok) {
        setPackMsg("Invalid pack: " + r.errors.join("; "));
        return;
      }
      if (r.pack.id === "default") {
        setPackMsg("The id 'default' is reserved, please change the pack id");
        return;
      }
      storage.savePack(r.pack);
      reloadPacks();
      setCfg((c) => ({ ...c, packId: r.pack.id, targetChampionIds: [r.pack.champions[0].id] }));
      setPackMsg(`Imported pack "${r.pack.name}" (${r.pack.champions.length} champions)`);
    } catch (err) {
      setPackMsg("Could not read file: " + (err as Error).message);
    }
  };

  const selected = cfg.targetChampionIds.map((id) => pack.champions.find((c) => c.id === id)).filter(Boolean) as typeof pack.champions;
  const odds = rs.shopOdds[cfg.startingLevel] ?? [];
  const objLabel = OBJECTIVES.find((o) => o.v === cfg.objective)?.label ?? "";

  return (
    <div className="screen setup">
      <div className="screen-bg" style={{ backgroundImage: `url(${ARENA_THEME.image})` }} aria-hidden />
      <header className="topnav">
        <button className="btn ghost sm" onClick={() => go("home")}>
          ← Home
        </button>
        <div className="topnav-title">
          <span className="kicker">Standard Mode</span>
          <h1>Session setup</h1>
        </div>
        <label className="pack-pill" title="Champion pool used for this session">
          <span>Champion pool</span>
          <select
            value={cfg.packId}
            onChange={(e) => {
              const p = packs.find((x) => x.id === e.target.value)!;
              setCfg((c) => ({ ...c, packId: p.id, targetChampionIds: [p.champions[0].id] }));
            }}
          >
            {packs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.champions.length}
              </option>
            ))}
          </select>
        </label>
      </header>

      <div className="setup-grid">
        <form
          id="setup-form"
          className="glass setup-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) {
              void requestLandscape();
              startSession(cfg);
            }
          }}
        >
          <section className="sec">
            <h2 className="sec-title">Difficulty</h2>
            <div className="diff-cards" role="radiogroup" aria-label="Difficulty">
              {(["EASY", "NORMAL", "HARD", "CUSTOM"] as Difficulty[]).map((d) => {
                const preset = d !== "CUSTOM" ? DIFFICULTY[d] : null;
                return (
                  <button
                    type="button"
                    key={d}
                    role="radio"
                    aria-checked={cfg.difficulty === d}
                    className={`diff-card d-${d.toLowerCase()} ${cfg.difficulty === d ? "on" : ""}`}
                    onClick={() => setCfg((c) => ({ ...c, difficulty: d, ...(preset ?? {}) }))}
                  >
                    <span className="dc-name">{{ EASY: "Easy", NORMAL: "Normal", HARD: "Hard", CUSTOM: "Custom" }[d]}</span>
                    <span className="dc-desc">
                      {preset ? `${(preset.durationMs ?? 0) / 1000}s · ${preset.startingGold} gold · Lv${preset.startingLevel}` : "Set your own values"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="sec">
            <h2 className="sec-title">Time & economy</h2>
            <div className="grid3">
              <Field label="Duration" error={errors.durationMs} suffix="sec">
                <input type="number" value={Number.isNaN(cfg.durationMs) ? "" : cfg.durationMs / 1000} onChange={(e) => set("durationMs", num(e.target.value) * 1000)} />
              </Field>
              <Field label="Starting gold" error={errors.startingGold} suffix="gold" hint={cfg.unlimitedGold ? "Unlimited gold is on" : undefined}>
                <input type="number" disabled={cfg.unlimitedGold === true} value={Number.isNaN(cfg.startingGold) ? "" : cfg.startingGold} onChange={(e) => set("startingGold", num(e.target.value))} />
              </Field>
              <Field label="Level" error={errors.startingLevel}>
                <input type="number" value={Number.isNaN(cfg.startingLevel) ? "" : cfg.startingLevel} onChange={(e) => set("startingLevel", num(e.target.value))} />
              </Field>
            </div>
            <div className="odds-strip" title={`Shop odds at level ${cfg.startingLevel}`}>
              {odds.map((o, i) =>
                o > 0 ? (
                  <div key={i} style={{ flex: o, background: COST_COLORS[i + 1] }}>
                    <span>{o}%</span>
                  </div>
                ) : null,
              )}
            </div>
          </section>

          <section className="sec">
            <h2 className="sec-title">Objective</h2>
            <div className="seg">
              {OBJECTIVES.map((o) => (
                <button type="button" key={o.v} className={cfg.objective === o.v ? "on" : ""} onClick={() => set("objective", o.v, false)}>
                  {o.short}
                </button>
              ))}
            </div>
            <div className="grid3">
              {(() => {
                const preplace = cfg.preplaceTargets !== false && ["MULTIPLE", "THREE_STAR"].includes(cfg.objective);
                const editable = preplace || ["MULTIPLE", "GOLD_EFFICIENCY"].includes(cfg.objective);
                const n = Number.isNaN(cfg.targetCopies) ? 0 : cfg.targetCopies;
                return (
                  <Field
                    label={preplace ? "Copies to buy" : "Copies per champion"}
                    error={errors.targetCopies}
                    hint={preplace ? `Starts with ${Math.max(0, 9 - n)} on board/bench → 3★` : editable ? undefined : "Set by objective"}
                  >
                    <input
                      type="number"
                      disabled={!editable}
                      value={Number.isNaN(cfg.targetCopies) ? "" : cfg.targetCopies}
                      onChange={(e) => set("targetCopies", num(e.target.value), false)}
                    />
                  </Field>
                );
              })()}
              <Field label="Roll limit" error={errors.maxRolls} hint="Leave empty for no limit">
                <input type="number" placeholder="∞" value={cfg.maxRolls ?? ""} onChange={(e) => set("maxRolls", optNum(e.target.value), false)} />
              </Field>
              <Field label="Roll budget" error={errors.goldBudget} suffix="gold">
                <input type="number" placeholder="∞" value={cfg.goldBudget ?? ""} onChange={(e) => set("goldBudget", optNum(e.target.value), false)} />
              </Field>
            </div>
          </section>

          <section className="sec">
            <h2 className="sec-title">Options</h2>
            <div className="switches">
              <Switch checked={cfg.unlimitedGold === true} onChange={(v) => set("unlimitedGold", v, false)} label="Unlimited gold" />
              <Switch checked={cfg.buyXpEnabled} onChange={(v) => set("buyXpEnabled", v, false)} label="Allow buying XP" />
              <Switch checked={cfg.pauseEnabled} onChange={(v) => set("pauseEnabled", v, false)} label="Allow pausing" />
              <Switch checked={cfg.endOnObjective} onChange={(v) => set("endOnObjective", v, false)} label="End when objective is met" />
              <Switch
                checked={cfg.opponentsEnabled !== false}
                onChange={(v) => set("opponentsEnabled", v, false)}
                label="7 opponents sharing the pool"
              />
              {["MULTIPLE", "THREE_STAR"].includes(cfg.objective) && (
                <Switch
                  checked={cfg.preplaceTargets !== false}
                  onChange={(v) => set("preplaceTargets", v, false)}
                  label="Start with target copies on board"
                />
              )}
            </div>
          </section>

          <SoundSection />

          <details className="sec advanced">
            <summary className="sec-title">Advanced · seed, gold cap, presets, import pack</summary>
            <div className="grid3">
              <Field label="Seed" error={errors.seed} hint="Same seed = same shop sequence">
                <div className="input-btn">
                  <input type="number" value={Number.isNaN(cfg.seed) ? "" : cfg.seed} onChange={(e) => set("seed", num(e.target.value), false)} />
                  <button type="button" title="Random seed" onClick={() => set("seed", generateSeed(), false)}>
                    🎲
                  </button>
                </div>
              </Field>
              <Field label="Gold cap" error={errors.goldCap} suffix="gold">
                <input type="number" placeholder="∞" value={cfg.goldCap ?? ""} onChange={(e) => set("goldCap", optNum(e.target.value), false)} />
              </Field>
            </div>

            <div className="sub">
              <div className="sub-title">Preset</div>
              <div className="input-btn">
                <input placeholder="Preset name…" value={presetName} onChange={(e) => setPresetName(e.target.value)} />
                <button
                  type="button"
                  disabled={!presetName.trim() || !valid}
                  onClick={() => {
                    storage.savePreset(presetName.trim(), cfg);
                    setPresets(storage.loadPresets());
                    setPresetName("");
                  }}
                >
                  Save
                </button>
              </div>
              <div className="preset-list">
                {Object.keys(presets).length === 0 && <span className="hint">No presets yet.</span>}
                {Object.entries(presets).map(([name, p]) => (
                  <span key={name} className="chip">
                    <button type="button" onClick={() => setCfg({ ...p })}>
                      {name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete preset ${name}`}
                      onClick={() => {
                        storage.deletePreset(name);
                        setPresets(storage.loadPresets());
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="sub">
              <div className="sub-title">Champion pack</div>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
              <div className="row-gap">
                <button type="button" className="btn ghost sm" onClick={() => fileRef.current?.click()}>
                  Import pack from JSON…
                </button>
                {storage.loadPacks().some((p) => p.id === pack.id && p.id !== "default") && (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => {
                      storage.deletePack(pack.id);
                      reloadPacks();
                      setCfg((c) => ({ ...c, packId: packs[0].id, targetChampionIds: [packs[0].champions[0].id] }));
                    }}
                  >
                    Remove this imported pack
                  </button>
                )}
              </div>
              {packMsg && <div className="f-hint">{packMsg}</div>}
              <div className="f-hint">Format: see docs/pack-format.md. Only import data and images you have the right to use.</div>
            </div>
          </details>
        </form>

        <section className="glass picker">
          <div className="picker-head">
            <h2 className="sec-title">Target champions</h2>
            <span className="count">{cfg.targetChampionIds.length}/6</span>
          </div>
          <div className={`tray ${errors.targetChampionIds ? "err" : ""}`}>
            {selected.length === 0 && <span className="hint">{errors.targetChampionIds ?? "Pick champions from the list below"}</span>}
            {selected.map((c) => (
              <button type="button" key={c.id} className="tray-item" style={{ ["--cost-color" as string]: COST_COLORS[c.cost] }} onClick={() => toggleTarget(c.id)} title="Remove">
                <span className="tray-img">
                  <Portrait name={c.name} url={c.portraitUrl} />
                </span>
                <span className="tray-name">{c.name}</span>
                <span className="tray-x">✕</span>
              </button>
            ))}
          </div>
          <div className="picker-tools">
            <input className="search" placeholder="Search name or trait…" value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div className="cost-tabs">
              <button type="button" className={costFilter == null ? "on" : ""} onClick={() => setCostFilter(null)}>
                All
              </button>
              {[1, 2, 3, 4, 5].map((c) => (
                <button type="button" key={c} className={costFilter === c ? "on" : ""} style={{ ["--cost-color" as string]: COST_COLORS[c] }} onClick={() => setCostFilter(costFilter === c ? null : c)}>
                  <span className="coin" />
                  {c}
                </button>
              ))}
            </div>
          </div>
          <div className="champ-grid">
            {visible.map((c) => {
              const on = cfg.targetChampionIds.includes(c.id);
              return (
                <button
                  type="button"
                  key={c.id}
                  className={`champ-pick ${on ? "on" : ""}`}
                  style={{ ["--cost-color" as string]: COST_COLORS[c.cost] }}
                  onClick={() => toggleTarget(c.id)}
                  aria-pressed={on}
                  title={`${c.name} · ${c.cost} gold · ${c.traits.join(", ")}`}
                >
                  <Portrait name={c.name} url={c.portraitUrl} />
                  <span className="cp-name">{c.name}</span>
                  <span className="cp-cost">{c.cost}</span>
                </button>
              );
            })}
            {visible.length === 0 && <p className="hint">No matching champions.</p>}
          </div>
        </section>
      </div>

      <footer className="glass launch-bar">
        <div className="lb-summary">
          <span>
            <b>{Number.isNaN(cfg.durationMs) ? "—" : cfg.durationMs / 1000}s</b> duration
          </span>
          <span>
            <b>{Number.isNaN(cfg.startingGold) ? "—" : cfg.startingGold}</b> gold
          </span>
          <span>
            <b>Lv{Number.isNaN(cfg.startingLevel) ? "—" : cfg.startingLevel}</b>
          </span>
          <span>
            <b>{objLabel}</b>
          </span>
          <span className="lb-targets">{selected.map((c) => c.name).join(", ") || "No targets selected"}</span>
        </div>
        {!valid && <span className="f-error">Check the highlighted fields</span>}
        <button type="submit" form="setup-form" className="btn primary launch" disabled={!valid}>
          Start
        </button>
      </footer>
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" aria-hidden>
        <span className="thumb" />
      </span>
      <span>{label}</span>
    </label>
  );
}

function SoundSection() {
  const { volume, muted } = useAudioSettings();
  const [slot, setSlot] = useState<(typeof SOUND_SLOTS)[number]>("roll");
  return (
    <section className="sec">
      <h2 className="sec-title">Sound</h2>
      <div className="sound-row">
        <Switch checked={!muted} onChange={(v) => sound.update({ muted: !v })} label="Sound on" />
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          disabled={muted}
          aria-label="Volume"
          onChange={(e) => sound.update({ volume: Number(e.target.value) / 100 })}
          onPointerUp={() => sound.play("buy")}
        />
        <span className="sound-vol">{Math.round(volume * 100)}%</span>
      </div>
      <div className="sound-test">
        <select value={slot} onChange={(e) => setSlot(e.target.value as typeof slot)} aria-label="Pick a sound to preview">
          {SOUND_SLOTS.map((s) => (
            <option key={s} value={s}>
              {SOUND_LABELS[s]}
              {sound.hasCustom(s) ? " (custom file)" : ""}
            </option>
          ))}
        </select>
        <button type="button" className="btn sm" disabled={muted} onClick={() => sound.play(slot)}>
          Play
        </button>
      </div>
      <p className="f-hint">Press M to mute/unmute in game. To use your own sounds, put files in public/sounds/ named {"<slot>"}.mp3, e.g. roll.mp3.</p>
    </section>
  );
}
