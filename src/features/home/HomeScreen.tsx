import { storage } from "../../infrastructure/persistence/storage";
import { Portrait } from "../../shared/components/Portrait";
import { COST_COLORS, fmtMs } from "../../shared/utils/format";
import { ARENA_THEME } from "../../theme/arena";
import { useSession } from "../standard-game/store/sessionStore";
import { ABOUT_INTRO, ABOUT_VI, FAQ } from "./about";

function timeAgo(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function HomeScreen() {
  const { go, packs } = useSession();
  const history = storage.loadHistory();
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
  const defaultPack = packs[0];

  return (
    <div className="screen home">
      <header className="appbar">
        <span className="wordmark">Roll Trainer</span>
        <span className="appbar-meta">
          Champion pool <b>{defaultPack.name}</b> · {defaultPack.champions.length} champions
        </span>
      </header>

      <main className="home-wrap">
        <section className="home-main">
          <div className="mode-banner panel" style={{ backgroundImage: `url(${ARENA_THEME.image})` }}>
            <div className="mb-body">
              <span className="mb-label">Teamfight Tactics practice</span>
              <h1>TFT roll practice</h1>
              <p>Practice rolldowns against the clock: roll, buy, sell and star up. Every session is recorded: missed opportunities, reaction time and gold efficiency.</p>
              <button className="btn primary big-cta" onClick={() => go("setup")}>
                Start
              </button>
            </div>
          </div>

          <div className="panel recent">
            <div className="panel-head">
              <h2>Recent sessions</h2>
              {n > 0 && <span className="hint">{n} sessions</span>}
            </div>
            {n === 0 ? (
              <div className="empty">
                <p>No sessions yet.</p>
              </div>
            ) : (
              <table className="table session-table">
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
            )}
          </div>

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
        </section>

        <aside className="home-side">
          <div className="panel">
            <div className="panel-head">
              <h2>Overview</h2>
            </div>
            <dl className="overview">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="panel muted-panel">
            <div className="panel-head">
              <h2>Recognition Mode</h2>
              <span className="hint">Coming soon</span>
            </div>
            <p className="hint">Identify champions from silhouettes, blurred and cropped art.</p>
          </div>
          <p className="home-foot">Data is stored only in this browser.</p>
          <p className="home-foot">
            A personal, non-commercial practice tool. Not endorsed or sponsored by Riot Games. Character art belongs to its respective owners.
          </p>
        </aside>
      </main>
    </div>
  );
}
