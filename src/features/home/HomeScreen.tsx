import { useEffect, useState } from "react";
import type { ScenarioConfig } from "../../domain/game/types";
import { storage, type HistoryEntry } from "../../infrastructure/persistence/storage";
import { requestLandscape } from "../../shared/device/landscape";
import { Portrait } from "../../shared/components/Portrait";
import { COST_COLORS, fmtMs } from "../../shared/utils/format";
import { ARENA_THEME } from "../../theme/arena";
import { defaultScenario } from "../scenario-setup/SetupScreen";
import { useSession } from "../standard-game/store/sessionStore";
import { ABOUT_INTRO, ABOUT_VI, FAQ } from "./about";

function timeAgo(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

const plural = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`;

interface Drill {
  title: string;
  desc: string;
  meta: string;
  cost: number;
  scenario: Partial<ScenarioConfig>;
}

/** One-click drills; the target is a random champion of the given cost. */
const DRILLS: Drill[] = [
  {
    title: "Hit a 2★ carry",
    desc: "Level 8 rolldown for a random 4-cost carry.",
    meta: "60 s · Lv8",
    cost: 4,
    scenario: { objective: "TWO_STAR", startingLevel: 8, startingGold: 60, durationMs: 60_000 },
  },
  {
    title: "3★ reroll",
    desc: "Slow-roll at level 6 for the last three copies of a 1-cost.",
    meta: "60 s · Lv6",
    cost: 1,
    scenario: { objective: "THREE_STAR", targetCopies: 3, startingLevel: 6, startingGold: 50, durationMs: 60_000 },
  },
  {
    title: "Speed find",
    desc: "Spot and buy a random 3-cost as fast as you can.",
    meta: "30 s · Lv7",
    cost: 3,
    scenario: { objective: "FIND", startingLevel: 7, startingGold: 30, durationMs: 30_000 },
  },
];

export function HomeScreen() {
  const { go, packs, startSession } = useSession();
  const history = storage.loadHistory();
  const defaultPack = packs[0];
  const champ = (packId: string, id: string) =>
    (packs.find((p) => p.id === packId) ?? packs[0]).champions.find((c) => c.id === id) ??
    packs.flatMap((p) => p.champions).find((c) => c.id === id);

  const n = history.length;
  const completed = history.filter((h) => h.objectiveCompleted).length;
  const totalPurchased = history.reduce((a, h) => a + h.purchased, 0);
  const totalMissed = history.reduce((a, h) => a + h.missed, 0);
  const totalMin = history.reduce((a, h) => a + h.durationMs, 0) / 60000;
  const totalRolls = history.reduce((a, h) => a + h.rolls, 0);
  const stats = [
    { label: "Sessions", value: n ? String(n) : "—" },
    { label: "Objective completed", value: n ? `${Math.round((completed / n) * 100)}%` : "—" },
    { label: "Miss rate", value: totalPurchased + totalMissed ? `${Math.round((totalMissed / (totalPurchased + totalMissed)) * 100)}%` : "—" },
    { label: "Rolls / min", value: totalMin > 0 ? (totalRolls / totalMin).toFixed(1) : "—" },
  ];

  const startDrill = (d: Drill) => {
    const pool = defaultPack.champions.filter((c) => c.isEnabled !== false && c.cost === d.cost);
    const target = pool[Math.floor(Math.random() * pool.length)] ?? defaultPack.champions[0];
    void requestLandscape();
    startSession({ ...defaultScenario(defaultPack.id, target.id), difficulty: "CUSTOM", ...d.scenario });
  };

  const art = { backgroundImage: `url(${ARENA_THEME.image})` };

  // Highlight the sidebar entry of the section in view.
  const [active, setActive] = useState("play");
  useEffect(() => {
    const ids = ["play", "history", "about"];
    const onScroll = () => {
      const mid = window.innerHeight * 0.4;
      let cur = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= mid) cur = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = ids[ids.length - 1];
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // ---- shared pieces ----
  const title = (
    <>
      <span className="mb-label">Teamfight Tactics practice</span>
      <h1>TFT roll practice</h1>
      <p className="h-lead">Practice rolldowns against the clock: roll, buy, sell and star up. Every session is recorded: missed opportunities, reaction time and gold efficiency.</p>
    </>
  );
  const startRow = (
    <div className="mb-actions">
      <button className="btn primary big-cta" onClick={() => go("setup")}>
        Start custom drill
      </button>
      <span className="mb-keys">
        <kbd>D</kbd> roll <kbd>F</kbd> buy XP <kbd>E</kbd> sell
      </span>
    </div>
  );
  const statTiles = (cls: string) => (
    <dl className={cls}>
      {stats.map((st) => (
        <div key={st.label}>
          <dt>{st.label}</dt>
          <dd>{st.value}</dd>
        </div>
      ))}
    </dl>
  );
  const drillCards = (cls: string) => (
    <div className={cls}>
      {DRILLS.map((d) => (
        <button key={d.title} className="panel drill" onClick={() => startDrill(d)}>
          <span className="drill-tag" style={{ ["--cost-color" as string]: COST_COLORS[d.cost] }}>
            {d.cost}-cost
          </span>
          <b>{d.title}</b>
          <span className="drill-desc">{d.desc}</span>
          <span className="drill-meta">{d.meta}</span>
        </button>
      ))}
      <div className="panel drill soon">
        <span className="drill-tag">Soon</span>
        <b>Recognition Mode</b>
        <span className="drill-desc">Identify champions from silhouettes, blurred and cropped art.</span>
        <span className="drill-meta">Coming soon</span>
      </div>
    </div>
  );
  const recent = () => (
    <section className="panel recent">
      <div className="panel-head">
        <h2>Recent sessions</h2>
        {n > 0 && <span className="hint">{plural(n, "session")}</span>}
      </div>
      {n === 0 ? (
        <p className="recent-fill">No sessions yet. Start a quick drill to see your rolls, misses and speed here.</p>
      ) : (
        <SessionTable history={history} champ={champ} compact={false} />
      )}
    </section>
  );
  const about = (
    <section className="panel about" aria-labelledby="about-title">
      <div className="panel-head">
        <h2 id="about-title">About Roll Trainer</h2>
      </div>
      <div className="about-body">
        <p>{ABOUT_INTRO}</p>
        <p lang="vi" className="hint">{ABOUT_VI}</p>
        {FAQ.map((f) => (
          <details key={f.q}>
            <summary>{f.q}</summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
  const foot = (
    <footer className="home-foot">
      Data is stored only in this browser. A personal, non-commercial practice tool, not endorsed or sponsored by Riot Games. Character art belongs to its respective
      owners.
    </footer>
  );
  const brand = (
    <span className="wordmark">
      Roll Trainer <span className="appbar-meta">· {defaultPack.name}</span>
    </span>
  );

  const nav = [
    { id: "play", label: "Play" },
    { id: "history", label: "History" },
    { id: "about", label: "About" },
  ];
  const goTo = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="screen home ly-a">
      <nav className="la-side" aria-label="Sections">
        <span className="la-logo" aria-hidden>
          ◆
        </span>
        {nav.map((x) => (
          <a key={x.id} href={`#${x.id}`} className={active === x.id ? "on" : ""} onClick={goTo(x.id)}>
            {x.label}
          </a>
        ))}
        <a className="la-gh" href="https://github.com/Astrq23/tft-roll-trainer" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </nav>
      <main className="la-main">
        <section id="play" className="la-stage" style={art}>
          <div className="la-top">
            {brand}
            {statTiles("stat-strip")}
          </div>
          <div className="la-hero">
            {title}
            {startRow}
          </div>
          {drillCards("drill-grid")}
        </section>
        <div className="la-below">
          <div id="history">{recent()}</div>
          <div id="about">{about}</div>
        </div>
        {foot}
      </main>
    </div>
  );
}

function SessionTable({
  history,
  champ,
  compact,
}: {
  history: HistoryEntry[];
  champ: (packId: string, id: string) => { name: string; cost: number; portraitUrl?: string } | undefined;
  compact: boolean;
}) {
  return (
    <table className={`table session-table ${compact ? "compact" : ""}`}>
      <thead>
        <tr>
          <th>Result</th>
          <th>Targets</th>
          <th className="num">Roll</th>
          <th className="num">Bought</th>
          <th className="num">Miss</th>
          <th className="num">Gold</th>
          <th className="num">Duration</th>
          <th className="num">When</th>
        </tr>
      </thead>
      <tbody>
        {history.slice(0, 10).map((h) => (
          <tr key={h.sessionId}>
            <td>
              <span className={`badge ${h.objectiveCompleted ? "ok" : "fail"}`}>{h.objectiveCompleted ? "Passed" : "Failed"}</span>
            </td>
            <td>
              <span className="s-targets">
                {h.targets.slice(0, 4).map((id) => {
                  const c = champ(h.packId, id);
                  return (
                    <span key={id} className="s-face" title={c?.name ?? id} style={{ ["--cost-color" as string]: COST_COLORS[c?.cost ?? 1] }}>
                      <Portrait name={c?.name ?? id} url={c?.portraitUrl} />
                    </span>
                  );
                })}
                <span className="s-names">{h.targets.map((id) => champ(h.packId, id)?.name ?? id).join(", ")}</span>
              </span>
            </td>
            <td className="num">{h.rolls}</td>
            <td className="num ok-text">{h.purchased}</td>
            <td className="num bad-text">{h.missed}</td>
            <td className="num">{h.goldSpent}</td>
            <td className="num">{fmtMs(h.durationMs)}</td>
            <td className="num muted">{timeAgo(h.finishedAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
