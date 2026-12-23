import { useEffect, useRef, useState } from "react";
import type { ScenarioConfig } from "../../domain/game/types";
import { storage } from "../../infrastructure/persistence/storage";
import { requestLandscape } from "../../shared/device/landscape";
import { COST_COLORS } from "../../shared/utils/format";
import { ARENA_THEME } from "../../theme/arena";
import { defaultScenario } from "../scenario-setup/SetupScreen";
import { canOpenHistory, useSession } from "../standard-game/store/sessionStore";
import { IconEye, IconOdds, IconPhone, IconPool, IconReplay, IconStars } from "../../shared/components/Icons";
import { ABOUT_INTRO, ABOUT_VI, FAQ, FEATURES, STEPS } from "./about";
import { TrainingLog } from "./TrainingLog";

interface Drill {
  title: string;
  desc: string;
  meta: string;
  cost: number;
  scenario: Partial<ScenarioConfig>;
}

const FEATURE_ICON = { odds: IconOdds, pool: IconPool, eye: IconEye, stars: IconStars, replay: IconReplay, phone: IconPhone };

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
  const { go, packs, startSession, openHistory } = useSession();
  const [history] = useState(() => storage.loadHistory());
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
  // After a sidebar click, keep that entry until the user scrolls by hand: a short page can stop
  // scrolling before the section reaches the top, and the spy would then pick a neighbour.
  const navLock = useRef(false);
  useEffect(() => {
    const ids = ["play", "history", "about"];
    const unlock = () => (navLock.current = false);
    const onScroll = () => {
      if (navLock.current) return;
      const mid = window.innerHeight * 0.4;
      let cur = ids[0];
      let curTop = -Infinity;
      for (const id of ids) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        // Sections side by side share a top: the first (left) one stands for that row.
        if (top != null && top <= mid && top > curTop + 1) (cur = id), (curTop = top);
      }
      // At the very bottom the last row may never reach the marker: pick that row (its first section, if two sit side by side).
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        const tops = ids.map((id) => document.getElementById(id)?.getBoundingClientRect().top ?? -Infinity);
        const lastRow = Math.max(...tops);
        cur = ids[tops.findIndex((t) => Math.abs(t - lastRow) < 2)];
      }
      setActive(cur);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const manual = ["wheel", "touchstart", "keydown"] as const;
    manual.forEach((t) => window.addEventListener(t, unlock, { passive: true }));
    return () => {
      window.removeEventListener("scroll", onScroll);
      manual.forEach((t) => window.removeEventListener(t, unlock));
    };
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
  const about = (
    <section className="about2" aria-labelledby="about-title" style={{ ["--about-art" as string]: `url(${ARENA_THEME.image})` }}>
      <header className="about2-head">
        <span className="eyebrow">About Roll Trainer</span>
        <h2 id="about-title">Practice the rolldown, not the whole game</h2>
        <p className="about2-lead">{ABOUT_INTRO}</p>
        <p lang="vi" className="about2-vi">
          {ABOUT_VI}
        </p>
      </header>
      <ol className="steps">
        {STEPS.map((st, i) => (
          <li key={st.title}>
            <span className="step-n">{String(i + 1).padStart(2, "0")}</span>
            <b>{st.title}</b>
            <span>{st.text}</span>
          </li>
        ))}
      </ol>
      <div className="features">
        <h3>What the trainer simulates</h3>
        <ul>
          {FEATURES.map((f) => {
            const Icon = FEATURE_ICON[f.icon];
            return (
              <li key={f.title}>
                <span className="feat-ico">
                  <Icon size={20} />
                </span>
                <b>{f.title}</b>
                <span>{f.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="faq-head">
        <h3>Questions</h3>
        <p>Short answers about the trainer, the shop odds and where your data is kept.</p>
      </div>
      <div className="faq-list">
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
    setActive(id);
    navLock.current = true;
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
          <div id="history">
            <TrainingLog history={history} champ={champ} canOpen={(h) => canOpenHistory(h, packs)} onOpen={(h) => openHistory(h)} onStart={() => go("setup")} />
          </div>
          <div id="about">{about}</div>
        </div>
        {foot}
      </main>
    </div>
  );
}

