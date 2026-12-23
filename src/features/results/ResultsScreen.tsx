import { useEffect, useMemo, useRef, useState } from "react";
import { requestLandscape } from "../../shared/device/landscape";
import { buildReport, median } from "../../domain/analytics/metrics";
import { replay, stateFingerprint } from "../../domain/game/engine";
import type { TrainingEvent, TrainingEventType } from "../../domain/game/types";
import { generateSeed } from "../../infrastructure/random/prng";
import { Portrait } from "../../shared/components/Portrait";
import { COST_COLORS, fmtMs, fmtNum, fmtPct } from "../../shared/utils/format";
import { ARENA_THEME } from "../../theme/arena";
import { useSession } from "../standard-game/store/sessionStore";

const FILTERS: { type: TrainingEventType; label: string }[] = [
  { type: "SHOP_REFRESHED", label: "Roll" },
  { type: "CHAMPION_PURCHASED", label: "Buy" },
  { type: "OPPORTUNITY_PURCHASED", label: "Target bought" },
  { type: "OPPORTUNITY_MISSED", label: "Miss" },
  { type: "OPPORTUNITY_EXPIRED", label: "Expired" },
  { type: "OPPORTUNITY_BLOCKED", label: "Blocked" },
  { type: "WRONG_PURCHASE", label: "Wrong buy" },
  { type: "CHAMPION_UPGRADED", label: "Star up" },
  { type: "PURCHASE_FAILED", label: "Buy failed" },
  { type: "SHOP_GENERATED", label: "New shop" },
];

const EVENT_LABEL: Partial<Record<TrainingEventType, string>> = {
  SHOP_REFRESHED: "Roll",
  SHOP_GENERATED: "New shop",
  CHAMPION_PURCHASED: "Buy",
  OPPORTUNITY_PURCHASED: "Target bought",
  OPPORTUNITY_MISSED: "Miss",
  OPPORTUNITY_EXPIRED: "Expired",
  OPPORTUNITY_BLOCKED: "Blocked",
  OPPORTUNITY_CLOSED_BLOCKED: "Closed while blocked",
  WRONG_PURCHASE: "Wrong buy",
  CHAMPION_UPGRADED: "Star up",
  PURCHASE_FAILED: "Buy failed",
  DELAYED_PURCHASE: "Slow buy",
};

const REASON_LABEL: Record<string, string> = {
  TIME_UP: "Time up",
  OBJECTIVE: "Objective met early",
  PLAYER_ENDED: "Ended by you",
};

// Status colors (outcomes) and categorical series (gold) — validated on the dark surface.
const STATUS = { good: "#0aac23", warning: "#fbb315", critical: "#dc3c3d", neutral: "#6b6478" };
const SERIES = ["#338ced", "#e76624", "#00a888"];

interface Segment {
  label: string;
  value: number;
  color: string;
  hint?: string;
}

/** Horizontal 100% stacked bar with 2px gaps, legend with values, hover tooltips. */
function StackedBar({ segments, unit = "" }: { segments: Segment[]; unit?: string }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  return (
    <div className="stack">
      <div className="stack-bar" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}${unit}`).join(", ")}>
        {total === 0 && <div className="stack-empty">No data</div>}
        {segments
          .filter((s) => s.value > 0)
          .map((s) => (
            <div key={s.label} className="stack-seg" style={{ flexGrow: s.value, background: s.color }}>
              <span className="viz-tip">
                <b>{s.label}</b>
                {s.value}
                {unit} · {Math.round((s.value / total) * 100)}%{s.hint ? <em>{s.hint}</em> : null}
              </span>
            </div>
          ))}
      </div>
      <ul className="legend">
        {segments.map((s) => (
          <li key={s.label}>
            <i style={{ background: s.color }} />
            <span>{s.label}</span>
            <b>
              {s.value}
              {unit}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Per-roll shop response latency: one series of bars + median reference line. */
function LatencyChart({ points }: { points: { rollId: number; ms: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 200;
  if (points.length === 0) return <p className="hint">No rolls measured.</p>;
  const pad = { l: 40, r: 64, t: 14, b: 22 };
  const max = Math.max(...points.map((p) => p.ms), 1);
  const unit = max > 4000 ? 2000 : max > 1000 ? 1000 : 250;
  const niceMax = Math.ceil(max / unit) * unit;
  const med = median(points.map((p) => p.ms)) ?? 0;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const step = iw / points.length;
  const bw = Math.max(2, Math.min(18, step - 2));
  const y = (v: number) => pad.t + ih - (v / niceMax) * ih;
  const ticks = [0, niceMax / 2, niceMax];
  const h = hover != null ? points[hover] : null;
  return (
    <div className="latency" ref={boxRef}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Response time for ${points.length} shops, median ${fmtMs(med)}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="axis">
              {t >= 1000 ? `${t / 1000}s` : `${t}ms`}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = pad.l + i * step + (step - bw) / 2;
          const top = y(p.ms);
          const hgt = Math.max(1, pad.t + ih - top);
          const r = Math.min(4, bw / 2, hgt);
          return (
            <g key={p.rollId}>
              <path
                d={`M${x},${pad.t + ih} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${pad.t + ih} Z`}
                className={`bar ${hover === i ? "on" : ""}`}
              />
              <rect x={pad.l + i * step} y={pad.t} width={step} height={ih} fill="transparent" onMouseEnter={() => setHover(i)} />
            </g>
          );
        })}
        <line x1={pad.l} x2={W - pad.r} y1={y(med)} y2={y(med)} className="median" />
        <text x={W - pad.r + 6} y={y(med) - 3} className="axis">
          median
        </text>
        <text x={W - pad.r + 6} y={y(med) + 11} className="axis strong">
          {fmtMs(med)}
        </text>
        <text x={pad.l} y={H - 5} className="axis">
          #1
        </text>
        <text x={W - pad.r} y={H - 5} textAnchor="end" className="axis">
          #{points.length}
        </text>
      </svg>
      {h && (
        <div className="latency-tip" style={{ left: `${((pad.l + hover! * step + step / 2) / W) * 100}%` }}>
          <b>Shop #{h.rollId}</b> {fmtMs(h.ms)}
        </div>
      )}
    </div>
  );
}

export function ResultsScreen() {
  const { ctx, state, commands, startSession, go, resultsFrom } = useSession();
  const [filters, setFilters] = useState<Set<TrainingEventType>>(
    new Set(["SHOP_REFRESHED", "CHAMPION_PURCHASED", "OPPORTUNITY_MISSED", "OPPORTUNITY_PURCHASED", "WRONG_PURCHASE"]),
  );
  const [picked, setPicked] = useState<TrainingEvent | null>(null);
  const [verify, setVerify] = useState<string | null>(null);
  const [showTable, setShowTable] = useState(false);

  const report = useMemo(() => (ctx && state ? buildReport(ctx, state) : null), [ctx, state]);
  if (!ctx || !state || !report) {
    return (
      <div className="screen results">
        <p>No results.</p>
        <button className="btn" onClick={() => go("home")}>
          Home
        </button>
      </div>
    );
  }
  const def = (id?: string) => (id ? ctx.champions.get(id) : undefined);
  const name = (id?: string) => (id ? def(id)?.name ?? id : "");
  const o = report.outcome;
  const unlimitedGold = ctx.scenario.unlimitedGold === true;
  const op = report.opportunities;
  const t = report.timing;
  const timeline = state.events.filter((e) => filters.has(e.type));
  const pickedOpp = picked?.opportunityId ? state.opportunities.find((x) => x.id === picked.opportunityId) : null;
  const latencies = state.shops.filter((s) => s.firstActionAtMs != null).map((s) => ({ rollId: s.rollId, ms: (s.firstActionAtMs as number) - s.generatedAtMs }));
  const progressPct = o.targetCopiesRequired ? Math.min(100, (o.targetCopiesAcquired / o.targetCopiesRequired) * 100) : 0;

  const kpis = [
    { label: "Miss rate", value: fmtPct(op.missRate), sub: `${op.missed} / ${op.missRateDenominator} (bought + missed)`, tone: op.missRate != null && op.missRate > 0.25 ? "bad" : "" },
    { label: "Target buy rate", value: fmtPct(op.purchaseRate), sub: `${op.purchased} / ${op.total} appearances` },
    { label: "Shop response (median)", value: fmtMs(t.shopResponse.median), sub: `best ${fmtMs(t.shopResponse.best)}` },
    { label: "Rolls / min", value: fmtNum(o.rollsPerMinute), sub: `${o.totalRolls} rolls` },
    { label: "Gold / target copy", value: fmtNum(o.goldPerTargetCopy), sub: `${o.goldSpent} gold spent` },
  ];

  const exportReplay = () => {
    const file = {
      format: "roll-trainer-replay",
      version: 1,
      rulesetId: ctx.ruleset.id,
      rulesetVersion: ctx.ruleset.version,
      scenario: ctx.scenario,
      sessionId: state.sessionId,
      commands,
      fingerprint: stateFingerprint(state),
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `replay-${state.sessionId}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="screen results">
      <div className="screen-bg" style={{ backgroundImage: `url(${ARENA_THEME.image})` }} aria-hidden />
      <header className="topnav">
        <button className="btn ghost sm" onClick={() => go("home")}>
          ← Home
        </button>
        <div className="topnav-title">
          <span className="kicker">{resultsFrom ? `Saved session · ${new Date(resultsFrom).toLocaleString()}` : "Session results"}</span>
          <h1>Stats</h1>
        </div>
        <div className="row-gap">
          <button className="btn ghost sm" onClick={() => go("setup")}>
            Change setup
          </button>
          <button className="btn sm" onClick={() => { void requestLandscape(); startSession({ ...ctx.scenario, seed: generateSeed() }); }}>
            New seed
          </button>
          <button className="btn primary sm" onClick={() => { void requestLandscape(); startSession({ ...ctx.scenario }); }}>
            Replay same seed
          </button>
        </div>
      </header>

      <main className="res-wrap">
        {/* Verdict */}
        <section className={`glass verdict ${o.objectiveCompleted ? "win" : "lose"}`}>
          <div className="ring" style={{ ["--p" as string]: progressPct }} role="img" aria-label={`${o.targetCopiesAcquired}/${o.targetCopiesRequired} target copies`}>
            <span>
              {o.targetCopiesAcquired}
              <small>/{o.targetCopiesRequired}</small>
            </span>
          </div>
          <div className="verdict-text">
            <span className={`badge ${o.objectiveCompleted ? "ok" : "fail"}`}>{o.objectiveCompleted ? "Objective met" : "Not met"}</span>
            <h2>{o.objectiveCompleted ? "Objective complete" : `${o.targetCopiesRemaining} target copies short`}</h2>
            <p>
              {REASON_LABEL[o.completionReason ?? ""] ?? "Ended"} · {fmtMs(o.sessionDurationMs)} · {unlimitedGold ? `${o.goldSpent} gold spent` : `${o.goldRemaining} gold left`}
            </p>
          </div>
          <div className="verdict-targets">
            {report.champions.map((c) => {
              const d = def(c.championId);
              return (
                <div key={c.championId} className="vt" style={{ ["--cost-color" as string]: COST_COLORS[d?.cost ?? 1] }}>
                  <span className="vt-img">
                    <Portrait name={c.name} url={d?.portraitUrl} />
                  </span>
                  <span className="vt-name">{c.name}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* KPIs */}
        <section className="kpi-row">
          {kpis.map((k) => (
            <div key={k.label} className={`glass kpi ${k.tone}`}>
              <span className="kpi-label">{k.label}</span>
              <span className="kpi-value">{k.value}</span>
              <span className="kpi-sub">{k.sub}</span>
            </div>
          ))}
        </section>

        <div className="res-grid2">
          <section className="glass card">
            <div className="card-head">
              <h3>Target opportunities</h3>
              <span className="hint">{op.total} appearances in shop</span>
            </div>
            <StackedBar
              segments={[
                { label: "Bought", value: op.purchased, color: STATUS.good },
                { label: "Missed (rolled past)", value: op.missed, color: STATUS.critical, hint: "Rolled while it was still buyable" },
                { label: "Expired", value: op.expired, color: STATUS.warning },
                { label: "Closed while blocked", value: op.closedBlocked, color: STATUS.neutral, hint: "Not enough gold / bench full" },
              ]}
            />
            <div className="mini-stats">
              <span>
                Slow buys (&gt;{fmtMs(ctx.ruleset.delayedPurchaseThresholdMs)}) <b>{op.delayed}</b>
              </span>
              <span>
                Wrong buys while target available <b>{op.wrongPurchases}</b>
              </span>
              <span>
                Blocked at some point <b>{op.blocked}</b> <small>({fmtMs(op.blockedDurationMs)})</small>
              </span>
              <span>
                Per shop <b>{op.grouped.purchased}</b> bought · <b>{op.grouped.missed}</b> missed / {op.grouped.total}
              </span>
            </div>
          </section>

          <section className="glass card">
            <div className="card-head">
              <h3>Gold spent</h3>
              <span className="hint">
                {unlimitedGold ? `${o.goldSpent} gold · unlimited` : `${o.goldSpent} gold · ${o.goldRemaining} left`}
              </span>
            </div>
            <StackedBar
              unit=" gold"
              segments={[
                { label: "Roll", value: o.goldSpentRolls, color: SERIES[0] },
                { label: "Champions", value: o.goldSpentUnits, color: SERIES[1] },
                { label: "XP", value: o.goldSpentXp, color: SERIES[2] },
              ]}
            />
            <div className="mini-stats">
              <span>
                Total rolls <b>{o.totalRolls}</b>
              </span>
              <span>
                Rolls / min <b>{fmtNum(o.rollsPerMinute)}</b>
              </span>
              <span>
                Gold / target copy <b>{fmtNum(o.goldPerTargetCopy)}</b>
              </span>
            </div>
          </section>
        </div>

        <section className="glass card">
          <div className="card-head">
            <h3>Response time per shop</h3>
            <span className="hint">From the shop appearing to your first action. This is action latency, not champion recognition time.</span>
            <button className="btn ghost sm" onClick={() => setShowTable((v) => !v)}>
              {showTable ? "Hide table" : "Show table"}
            </button>
          </div>
          <LatencyChart points={latencies} />
          <div className="mini-stats">
            <span>
              Average <b>{fmtMs(t.shopResponse.average)}</b>
            </span>
            <span>
              Median <b>{fmtMs(t.shopResponse.median)}</b>
            </span>
            <span>
              Fastest <b>{fmtMs(t.shopResponse.best)}</b>
            </span>
            <span>
              Slowest <b>{fmtMs(t.shopResponse.slowest)}</b>
            </span>
            <span>
              Appear → buy (median) <b>{fmtMs(t.timeToPurchase.median)}</b>
            </span>
          </div>
          {showTable && (
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Shop</th>
                    <th>Response</th>
                  </tr>
                </thead>
                <tbody>
                  {latencies.map((p) => (
                    <tr key={p.rollId}>
                      <td>#{p.rollId}</td>
                      <td>{fmtMs(p.ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="glass card">
          <div className="card-head">
            <h3>Per target champion</h3>
          </div>
          <div className="target-cards">
            {report.champions.map((c) => {
              const d = def(c.championId);
              return (
                <div key={c.championId} className="tc" style={{ ["--cost-color" as string]: COST_COLORS[d?.cost ?? 1] }}>
                  <div className="tc-head">
                    <span className="tc-img">
                      <Portrait name={c.name} url={d?.portraitUrl} />
                    </span>
                    <div>
                      <div className="tc-name">{c.name}</div>
                      <div className="hint">{c.appearances} appearances · conversion {fmtPct(c.conversion)}</div>
                    </div>
                  </div>
                  <div className="tc-stats">
                    <span>
                      <b className="ok">{c.purchased}</b>bought
                    </span>
                    <span>
                      <b className="bad">{c.missed}</b>missed
                    </span>
                    <span>
                      <b>{c.expired}</b>expired
                    </span>
                    <span>
                      <b>{c.closedBlocked}</b>blocked
                    </span>
                    <span>
                      <b>{fmtMs(c.medianTimeToPurchaseMs)}</b>to buy
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="glass card">
          <div className="card-head">
            <h3>Timeline</h3>
            <span className="hint">Select an event for details. Only observable actions are recorded.</span>
          </div>
          <div className="filters">
            {FILTERS.map((f) => (
              <button
                key={f.type}
                className={`chip ${filters.has(f.type) ? "on" : ""}`}
                onClick={() => {
                  const n = new Set(filters);
                  n.has(f.type) ? n.delete(f.type) : n.add(f.type);
                  setFilters(n);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="timeline-wrap">
            <ol className="timeline">
              {timeline.map((e) => (
                <li key={e.id}>
                  <button className={`tl-item ev-${e.type} ${picked?.id === e.id ? "on" : ""}`} onClick={() => setPicked(e)}>
                    <span className="ev-t">{(e.elapsedMs / 1000).toFixed(1)}s</span>
                    <span className="ev-type">{EVENT_LABEL[e.type] ?? e.type}</span>
                    <span className="ev-d">
                      {e.championId && (
                        <span className="tl-face" style={{ ["--cost-color" as string]: COST_COLORS[def(e.championId)?.cost ?? 1] }}>
                          <Portrait name={name(e.championId)} url={def(e.championId)?.portraitUrl} />
                        </span>
                      )}
                      {name(e.championId)}
                      {e.slotIndex != null && <small> · slot {e.slotIndex + 1}</small>}
                      {e.rollId != null && <small> · shop #{e.rollId}</small>}
                    </span>
                  </button>
                </li>
              ))}
              {timeline.length === 0 && <li className="hint">No events match the filter.</li>}
            </ol>
            <aside className="tl-detail">
              {picked ? (
                <>
                  <h4>{EVENT_LABEL[picked.type] ?? picked.type}</h4>
                  <dl className="kv">
                    <dt>Time</dt>
                    <dd>{fmtMs(picked.elapsedMs)}</dd>
                    {picked.rollId != null && (
                      <>
                        <dt>Shop</dt>
                        <dd>#{picked.rollId}</dd>
                      </>
                    )}
                    {picked.slotIndex != null && (
                      <>
                        <dt>Slot</dt>
                        <dd>{picked.slotIndex + 1}</dd>
                      </>
                    )}
                    {picked.championId && (
                      <>
                        <dt>Champion</dt>
                        <dd>{name(picked.championId)}</dd>
                      </>
                    )}
                    {pickedOpp && (
                      <>
                        <dt>Appeared at</dt>
                        <dd>{fmtMs(pickedOpp.openedAtMs)}</dd>
                        <dt>Closed at</dt>
                        <dd>{fmtMs(pickedOpp.closedAtMs)}</dd>
                        {pickedOpp.goldBeforeClose != null && (
                          <>
                            <dt>Gold before → after roll</dt>
                            <dd>
                              {pickedOpp.goldBeforeClose} → {pickedOpp.goldAfterClose}
                            </dd>
                          </>
                        )}
                        <dt>Buyable at that moment?</dt>
                        <dd>{pickedOpp.purchasableAtClose == null ? "—" : pickedOpp.purchasableAtClose ? "Yes" : "No"}</dd>
                      </>
                    )}
                    {picked.goldBefore != null && !pickedOpp && (
                      <>
                        <dt>Gold</dt>
                        <dd>
                          {picked.goldBefore} → {picked.goldAfter}
                        </dd>
                      </>
                    )}
                  </dl>
                </>
              ) : (
                <p className="hint">No event selected.</p>
              )}
            </aside>
          </div>
        </section>

        <section className="glass card replay-card">
          <div>
            <h3>Replay</h3>
            <p className="hint">
              Seed <code>{ctx.scenario.seed}</code> · ruleset {ctx.ruleset.version} · {commands.length} commands · checksum <code>{stateFingerprint(state)}</code>
            </p>
          </div>
          <div className="row-gap">
            {verify && <span className={verify.startsWith("✓") ? "ok-text" : "bad-text"}>{verify}</span>}
            <button
              className="btn ghost sm"
              onClick={() => {
                const r = replay(ctx, state.sessionId, commands);
                setVerify(stateFingerprint(r) === stateFingerprint(state) ? "✓ Replay matches exactly" : "✗ Replay does not match");
              }}
            >
              Verify replay
            </button>
            <button className="btn ghost sm" onClick={exportReplay}>
              Download replay JSON
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
