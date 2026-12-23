import { useState } from "react";
import type { ChampionDef } from "../../domain/game/types";
import { HISTORY_MAX, type HistoryEntry } from "../../infrastructure/persistence/storage";
import { Portrait } from "../../shared/components/Portrait";
import { COST_COLORS, fmtMs } from "../../shared/utils/format";

const PAGE_SIZE = 6;

const OBJECTIVE: Record<string, string> = {
  FIND: "Find 1 copy",
  TWO_STAR: "Reach 2★",
  THREE_STAR: "Reach 3★",
  MULTIPLE: "Collect copies",
  GOLD_EFFICIENCY: "Gold efficiency",
};

export function timeAgo(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

type ChampLookup = (packId: string, id: string) => ChampionDef | undefined;

interface Props {
  history: HistoryEntry[];
  champ: ChampLookup;
  canOpen: (h: HistoryEntry) => boolean;
  onOpen: (h: HistoryEntry) => void;
  onStart: () => void;
}

/** Personal bests over the kept sessions. */
function bests(history: HistoryEntry[]) {
  const cleared = history.filter((h) => h.objectiveCompleted);
  const fastest = cleared.length ? Math.min(...cleared.map((h) => h.durationMs)) : null;
  const rpm = history.filter((h) => h.durationMs > 0).map((h) => h.rolls / (h.durationMs / 60000));
  let streak = 0;
  for (const h of history) {
    if (!h.objectiveCompleted) break;
    streak++;
  }
  const clean = cleared.filter((h) => h.missed === 0).length;
  return [
    { label: "Fastest clear", value: fastest != null ? fmtMs(fastest) : "—", sub: "objective met" },
    { label: "Best roll speed", value: rpm.length ? Math.max(...rpm).toFixed(1) : "—", sub: "rolls / min" },
    { label: "Clear streak", value: String(streak), sub: streak === 1 ? "session in a row" : "sessions in a row" },
    { label: "Clean clears", value: String(clean), sub: "no missed target" },
  ];
}

export function TrainingLog({ history, champ, canOpen, onOpen, onStart }: Props) {
  const [page, setPage] = useState(0);
  const n = history.length;
  const pages = Math.max(1, Math.ceil(n / PAGE_SIZE));
  const rows = history.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const names = (h: HistoryEntry) => h.targets.map((id) => champ(h.packId, id)?.name ?? id).join(", ");

  return (
    <section className="log" aria-labelledby="log-title">
      <header className="log-head">
        <div>
          <span className="eyebrow">Your training</span>
          <h2 id="log-title">Training log</h2>
        </div>
        {n > 0 && (
          <div className="form-strip" aria-label={`Last ${n} sessions, oldest to newest`}>
            <span className="form-cap">Last {n}</span>
            <span className="form-chips">
              {[...history].reverse().map((h) => {
                const openable = canOpen(h);
                return (
                  <button
                    key={h.sessionId}
                    className={`form-chip ${h.objectiveCompleted ? "win" : "loss"}`}
                    disabled={!openable}
                    title={`${h.objectiveCompleted ? "Cleared" : "Failed"} · ${names(h)} · ${timeAgo(h.finishedAt)}`}
                    onClick={() => onOpen(h)}
                  >
                    {h.objectiveCompleted ? "✓" : "✕"}
                  </button>
                );
              })}
            </span>
          </div>
        )}
      </header>

      {n === 0 ? (
        <div className="log-empty">
          <b>No sessions yet</b>
          <span>Finish a drill and it shows up here: result, rolls, misses and time. Select it later to replay the full stats.</span>
          <button className="btn primary" onClick={onStart}>
            Start your first drill
          </button>
        </div>
      ) : (
        <>
          <dl className="log-bests">
            {bests(history).map((b) => (
              <div key={b.label}>
                <dt>{b.label}</dt>
                <dd>{b.value}</dd>
                <dd className="sub">{b.sub}</dd>
              </div>
            ))}
          </dl>

          <ol className="log-grid">
            {rows.map((h) => {
              const openable = canOpen(h);
              const sc = h.replay?.scenario;
              const lead = champ(h.packId, h.targets[0]);
              const art = lead?.splashLargeUrl ?? lead?.splashUrl ?? lead?.portraitUrl;
              return (
                <li key={h.sessionId}>
                  <button
                    className={`log-card ${h.objectiveCompleted ? "win" : "loss"}`}
                    disabled={!openable}
                    title={openable ? "Open the stats for this session" : "Stats were not saved for this session (played before this was added, or with an older pack)"}
                    onClick={() => onOpen(h)}
                  >
                    {art && <span className="lc-art" style={{ backgroundImage: `url(${art})` }} aria-hidden />}
                    <span className="lc-top">
                      <span className="lc-result">{h.objectiveCompleted ? "✓ Cleared" : "✕ Failed"}</span>
                      <span className="lc-when">{timeAgo(h.finishedAt)}</span>
                    </span>
                    <span className="lc-who">
                      <span className="lc-faces">
                        {h.targets.slice(0, 4).map((id) => {
                          const c = champ(h.packId, id);
                          return (
                            <span key={id} className="lc-face" style={{ ["--cost-color" as string]: COST_COLORS[c?.cost ?? 1] }}>
                              <Portrait name={c?.name ?? id} url={c?.portraitUrl} />
                            </span>
                          );
                        })}
                      </span>
                      <span className="lc-names">
                        <b>{names(h)}</b>
                        {sc && (
                          <small>
                            {OBJECTIVE[sc.objective] ?? sc.objective} · Lv{sc.startingLevel} · {Math.round(sc.durationMs / 1000)} s
                          </small>
                        )}
                      </span>
                    </span>
                    <span className="lc-stats">
                      <span>
                        <b>{h.rolls}</b> rolls
                      </span>
                      <span>
                        <b className="ok-text">{h.purchased}</b> bought
                      </span>
                      <span>
                        <b className={h.missed > 0 ? "bad-text" : ""}>{h.missed}</b> missed
                      </span>
                      <span>
                        <b>{fmtMs(h.durationMs)}</b>
                      </span>
                    </span>
                    {openable && <span className="lc-cta">View stats →</span>}
                  </button>
                </li>
              );
            })}
          </ol>

          <footer className="log-foot">
            <span>The last {HISTORY_MAX} sessions are kept in this browser.</span>
            {pages > 1 && (
              <nav className="pager-nav" aria-label="Session pages">
                <button className="pager-n" disabled={page === 0} aria-label="Previous page" onClick={() => setPage(page - 1)}>
                  ‹
                </button>
                {Array.from({ length: pages }, (_, i) => (
                  <button key={i} className={`pager-n ${i === page ? "on" : ""}`} aria-current={i === page ? "page" : undefined} onClick={() => setPage(i)}>
                    {i + 1}
                  </button>
                ))}
                <button className="pager-n" disabled={page >= pages - 1} aria-label="Next page" onClick={() => setPage(page + 1)}>
                  ›
                </button>
              </nav>
            )}
          </footer>
        </>
      )}
    </section>
  );
}
