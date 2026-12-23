import { IconClose, IconFlag, IconFlame, IconList, IconLock, IconPause, IconPlay, IconRefresh, IconVolume, IconXpSolid } from "../../shared/components/Icons";
import { useLandscapeStage } from "../../shared/device/landscape";
import { sound } from "../../shared/audio/sound";
import { useAudioSettings } from "../../shared/audio/useAudioSettings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getEconomy,
  getPoolByCost,
  getShopCards,
  getTargetProgress,
  getUnitView,
} from "../../domain/game/selectors";
import type { EngineContext, GameCommand, Opponent, OpponentUnit, Position, TrainingEvent } from "../../domain/game/types";
import { Portrait } from "../../shared/components/Portrait";
import { COST_COLORS, REASON_TEXT, fmtClock } from "../../shared/utils/format";
import { Scoreboard, playerRows } from "./components/Scoreboard";
import { ShopCard } from "./components/ShopCard";
import { UnitToken } from "./components/UnitToken";
import { START_COUNTDOWN_MS, useSession } from "./store/sessionStore";
import { ARENA_THEME } from "../../theme/arena";

const pct = (r: { left: number; top: number; width: number; height: number }) => ({
  left: `${r.left}%`,
  top: `${r.top}%`,
  width: `${r.width}%`,
  height: `${r.height}%`,
});

interface Toast {
  id: number;
  text: string;
  kind: "ok" | "err" | "info";
}

let toastId = 0;

export function GameScreen() {
  const { ctx, state, dispatch, elapsedNow, restoredNotice, dismissRestoreNotice, packs } = useSession();
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** Opponent whose arena is shown; null = your own board. */
  const [viewing, setViewing] = useState<string | null>(null);
  const viewingRef = useRef(viewing);
  viewingRef.current = viewing;
  // Other players' boards can only be viewed during the scouting phase; when it ends,
  // jump back to your own board and keep it locked there.
  const status = useSession((s) => s.state?.status);
  const scouting = status === "READY";
  useEffect(() => {
    if (!scouting) setViewing(null);
  }, [scouting]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [showLog, setShowLog] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const lastWarnSec = useRef<number | null>(null);
  const [remaining, setRemaining] = useState(ctx ? ctx.scenario.durationMs : 0);
  const timeUpSent = useRef(false);
  const stageRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const [view, setView] = useState({ w: 0, h: 0, dockH: 0 });
  const stageStyle = useLandscapeStage();

  // Track viewport + dock size so the arena can "cover" the screen with pixel-exact overlays.
  useEffect(() => {
    const measure = () => {
      const st = stageRef.current;
      if (!st) return;
      setView({ w: st.clientWidth, h: st.clientHeight, dockH: dockRef.current?.offsetHeight ?? 0 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (stageRef.current) ro.observe(stageRef.current);
    if (dockRef.current) ro.observe(dockRef.current);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const toast = useCallback((text: string, kind: Toast["kind"] = "err") => {
    const id = ++toastId;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1800);
  }, []);

  const run = useCallback(
    (cmd: GameCommand) => {
      const before = useSession.getState().state;
      // Scouting phase: the roll clock hasn't started, shop actions are simply ignored.
      if (before?.status === "READY") return { ok: false as const, reason: "SESSION_NOT_RUNNING" as const };
      const r = dispatch(cmd);
      if (!r.ok) {
        sound.play("error");
        toast(REASON_TEXT[r.reason] ?? r.reason);
      }
      else {
        const after = useSession.getState().state;
        if (before && after && after.level > before.level) toast(`Level ${after.level}! Board: ${after.level} units`, "info");
        if (before && after) {
          const ups = after.events.slice(before.events.length).filter((e) => e.type === "CHAMPION_UPGRADED");
          for (const u of ups) {
            const name = ctx?.champions.get(u.championId ?? "")?.name;
            toast(`${name} upgraded to ${(u.metadata as { toStar: number }).toStar}★`, "ok");
          }
        }
      }
      return r;
    },
    [dispatch, toast, ctx],
  );

  // Timer loop: display only; the engine is told TIME_UP once.
  useEffect(() => {
    if (!ctx) return;
    let raf = 0;
    const tick = () => {
      const rem = ctx.scenario.durationMs - elapsedNow();
      setRemaining(rem);
      // Tick once per second during the last 5 seconds.
      const sec = Math.ceil(rem / 1000);
      if (rem > 0 && sec <= 5 && sec !== lastWarnSec.current) {
        lastWarnSec.current = sec;
        sound.play("time_warning");
      }
      const st = useSession.getState().state;
      if (rem <= 0 && !timeUpSent.current && st && (st.status === "RUNNING" || st.status === "PAUSED")) {
        timeUpSent.current = true;
        dispatch({ type: "TIME_UP" });
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ctx, elapsedNow, dispatch]);

  // Keyboard shortcuts (ignored while typing in form fields).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useSession.getState().state;
      if (!st) return;
      const k = e.key.toLowerCase();
      if (k === "m") {
        sound.update({ muted: !sound.getSettings().muted });
        return;
      }
      if (k === "1" && !e.repeat) {
        // Cycle through the players' arenas in scoreboard order (scouting phase only).
        const s2 = useSession.getState();
        if (s2.ctx && s2.state && s2.state.opponents.length && s2.state.status === "READY") {
          const ids = playerRows(s2.ctx, s2.state).map((r) => r.id);
          const cur = ids.indexOf(viewingRef.current ?? "you");
          const next = ids[(cur + 1) % ids.length];
          setViewing(next === "you" ? null : next);
          setHovered(null);
        }
        e.preventDefault();
        return;
      }
      if (k === "escape" && viewingRef.current) {
        setViewing(null);
        e.preventDefault();
        return;
      }
      if (st.status === "READY") {
        // Scouting phase: only Enter (start now) besides player switching.
        if (k === "enter") {
          e.preventDefault();
          useSession.getState().beginRun();
        }
        return;
      }
      if (k === "d") run({ type: "ROLL_SHOP" });
      else if (k === "f") run({ type: "BUY_XP" });
      else if (k === "e" || k === "s") {
        // Sell the unit under the cursor; fall back to the selected unit.
        const target = hovered ?? selected;
        if (!target) return;
        run({ type: "SELL_UNIT", instanceId: target });
        if (target === selected) setSelected(null);
        setHovered(null);
      } else if (k === "escape") {
        setSelected(null);
        setShowOdds(false);
        setConfirmExit(false);
      } else if (k === " ") {
        if (!ctx?.scenario.pauseEnabled) return;
        e.preventDefault();
        run({ type: st.status === "PAUSED" ? "RESUME" : "PAUSE" });
      } else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, selected, hovered, ctx]);

  const pack = useMemo(() => packs.find((p) => p.id === ctx?.scenario.packId) ?? packs[0], [packs, ctx]);

  if (!ctx || !state) return null;

  const eco = getEconomy(ctx, state);
  const viewedOp = viewing ? state.opponents.find((o) => o.id === viewing) ?? null : null;
  const viewedBoard = viewedOp ? placeOpponentBoard(viewedOp, ctx.ruleset.boardCols, ctx.ruleset.boardRows) : [];
  // Decorative "hit streak": consecutive target opportunities bought; a miss resets it.
  let streak = 0;
  for (const ev of state.events) {
    if (ev.type === "OPPORTUNITY_PURCHASED") streak++;
    else if (ev.type === "OPPORTUNITY_MISSED") streak = 0;
  }
  const cards = getShopCards(ctx, state);
  const targets = getTargetProgress(ctx, state);
  const pool = getPoolByCost(ctx, state);
  const paused = state.status === "PAUSED";
  const timerClass = remaining <= 5000 ? "critical" : remaining <= 10000 ? "warning" : "";

  const moveTo = (to: Position, id = dragging ?? selected) => {
    if (!id) return;
    const r = run({ type: "MOVE_UNIT", instanceId: id, to });
    if (r.ok) setSelected(null);
  };
  const sell = (id: string) => {
    run({ type: "SELL_UNIT", instanceId: id });
    setSelected(null);
  };
  const dropProps = (to: Position) => ({
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain");
      if (id) moveTo(to, id);
      setDragging(null);
    },
  });

  const cols = ctx.ruleset.boardCols;
  const rows = ctx.ruleset.boardRows;
  const selectedView = getUnitView(ctx, state, selected);
  const boardFull = eco.boardCount >= eco.boardCapacity;

  const infoView = selectedView ?? getUnitView(ctx, state, hovered);
  const arena = computeArenaLayout(view.w, view.h, view.dockH, cols, rows);
  const timePct = Math.max(0, Math.min(100, (remaining / ctx.scenario.durationMs) * 100));

  const renderUnit = (id: string | null, location: string) => {
    const view = getUnitView(ctx, state, id);
    if (!view) return null;
    return (
      <UnitToken
        unit={view}
        location={location}
        selected={selected === view.instanceId}
        onSelect={() => {
          sound.play("click");
          setSelected(selected === view.instanceId ? null : view.instanceId);
        }}
        onDragStart={(i) => {
          sound.play("drag");
          setDragging(i);
        }}
        onDragEnd={() => setDragging(null)}
        onHover={(h) => setHovered(h ? view.instanceId : null)}
      />
    );
  };

  return (
    <div className={`game ${paused ? "is-paused" : ""}`} style={stageStyle} onClick={() => setSelected(null)}>
      {/* TOP HUD */}
      <header className="hud-top">
        <div className="hud-left">
          <span className="brand-mini">Roll Trainer</span>
          {ctx.ruleset.isApproximation && (
            <span className="tb-chip warn" title="No interest, win/loss streaks, round income or combat.">
              Simplified ruleset
            </span>
          )}
        </div>
        <div className={`stage-pill ${timerClass}`} role="timer">
          <span className="stage-label">Roll drill</span>
          <span className="stage-time">{fmtClock(remaining)}</span>
          <div className="stage-bar">
            <div style={{ width: `${timePct}%` }} />
          </div>
          {timerClass === "critical" && <span className="sr-only">Time almost up</span>}
        </div>
        <div className="hud-right">
          {ctx.scenario.pauseEnabled && (
            <button className="icon-btn" title="Pause (Space)" onClick={(e) => (e.stopPropagation(), run({ type: paused ? "RESUME" : "PAUSE" }))}>
              {paused ? <IconPlay size={14} /> : <IconPause size={14} />}
            </button>
          )}
          <MuteButton />
          <button className="icon-btn" title="Event log" onClick={(e) => (e.stopPropagation(), setShowLog((v) => !v))}>
            <IconList size={14} />
          </button>
          <button
            className="icon-btn"
            title={scouting ? "Available once the clock starts" : "End and view results"}
            disabled={scouting}
            onClick={(e) => (e.stopPropagation(), run({ type: "END" }))}
          >
            <IconFlag size={14} />
          </button>
          <button className="icon-btn" title="Quit" onClick={(e) => (e.stopPropagation(), setConfirmExit(true))}>
            <IconClose size={14} />
          </button>
        </div>
      </header>

      {restoredNotice && (
        <div className="banner" onClick={dismissRestoreNotice}>
          Restored your session in progress (replayed {useSession.getState().commands.length} commands). Click to dismiss.
        </div>
      )}

      {/* STAGE: board on a tilted plane, floating HUDs */}
      <main className="stage" ref={stageRef}>
        <aside className="target-hud" aria-label="Target progress">
          <div className="hud-title">Targets</div>
          {targets.map((t) => {
            const def = ctx.champions.get(t.championId);
            return (
              <div key={t.championId} className={`target-row ${t.completed ? "done" : ""}`}>
                <div className="target-portrait" style={{ ["--cost-color" as string]: COST_COLORS[def?.cost ?? 1] }}>
                  <Portrait name={t.name} url={def?.portraitUrl} />
                </div>
                <div className="target-info">
                  <div className="target-name">
                    {t.name} {t.completed && <span className="check">✓</span>}
                  </div>
                  <div className="bar">
                    <div style={{ width: `${Math.min(100, (t.ownedCopies / t.requiredCopies) * 100)}%` }} />
                  </div>
                  <div className="target-count">
                    {t.ownedCopies}/{t.requiredCopies}
                  </div>
                </div>
              </div>
            );
          })}
          <div className="hud-meta">
            Roll {eco.rollCount}
            {eco.maxRolls != null && `/${eco.maxRolls}`} · Spent {eco.goldSpent}
          </div>
        </aside>

        {viewedOp ? (
          <div className="unit-cap" title={`${viewedOp.name}: units on board / level`}>
            <span>{viewedOp.board.length}</span>/{viewedOp.level}
          </div>
        ) : (
          <div className={`unit-cap ${boardFull ? "full" : ""}`} title="Units on board / max for your level">
            <span>{eco.boardCount}</span>/{eco.boardCapacity}
          </div>
        )}

        <div
          className="arena-frame"
          style={{
            backgroundImage: `url(${ARENA_THEME.image})`,
            left: arena.left,
            top: arena.top,
            width: arena.width,
            height: arena.height,
            ["--hex" as string]: `${arena.hexW}px`,
            ["--hex-h" as string]: `${arena.hexH}px`,
            ["--hex-opacity" as string]: ARENA_THEME.hexOpacity,
          }}
        >
          <div className="board-area" aria-label="Board (no combat simulation)" style={pct(ARENA_THEME.board)}>
            {Array.from({ length: arena.totalRows }).map((_, r) =>
              Array.from({ length: cols }).map((_, c) => {
                const enemy = r < arena.enemyRows;
                const cell = {
                  left: c * arena.hexW + (r % 2 === 0 ? arena.hexW / 2 : 0),
                  top: r * arena.hexH * 0.75,
                  width: arena.hexW,
                  height: arena.hexH,
                };
                if (enemy) {
                  // Opponent half, rotated 180°: their front row is the one next to yours.
                  const u = viewedOp ? viewedBoard[(arena.enemyRows - 1 - r) * cols + (cols - 1 - c)] : null;
                  return (
                    <div key={`e${r}-${c}`} className="hex enemy" style={cell} aria-hidden={!u}>
                      {u && <StaticUnit ctx={ctx} unit={u} />}
                    </div>
                  );
                }
                const index = (r - arena.enemyRows) * cols + c;
                const id = state.board[index];
                const canDrop = !!dragging && (id != null || !boardFull || state.board.includes(dragging));
                return (
                  <div
                    key={`p${r}-${c}`}
                    style={cell}
                    className={`hex ${dragging ? (canDrop ? "drop-ok" : "drop-bad") : ""} ${selected && !id ? "can-place" : ""}`}
                    onClick={(e) => {
                      if (selected && !id) {
                        e.stopPropagation();
                        moveTo({ zone: "BOARD", index });
                      }
                    }}
                    {...dropProps({ zone: "BOARD", index })}
                  >
                    {renderUnit(id, `Board hex ${index + 1}`)}
                  </div>
                );
              }),
            )}
          </div>
          <section className="bench" aria-label="Bench" style={pct(ARENA_THEME.bench)}>
            {state.bench.map((id, index) => (
              <div
                key={index}
                className={`bench-slot ${dragging ? "drop-ok" : ""} ${selected && !id ? "can-place" : ""}`}
                onClick={(e) => {
                  if (selected && !id) {
                    e.stopPropagation();
                    moveTo({ zone: "BENCH", index });
                  }
                }}
                {...dropProps({ zone: "BENCH", index })}
              >
                {renderUnit(id, `Bench slot ${index + 1}`)}
              </div>
            ))}
          </section>
          {viewedOp && (
            <section className="bench enemy-bench" aria-label={`${viewedOp.name}'s bench`} style={pct(ARENA_THEME.enemyBench)}>
              {/* Mirrored: their first bench slot is on your right. */}
              {state.bench.map((_, i) => {
                const u = viewedOp.bench[state.bench.length - 1 - i];
                return (
                  <div key={i} className="bench-slot">
                    {u && <StaticUnit ctx={ctx} unit={u} />}
                  </div>
                );
              })}
            </section>
          )}
        </div>

        {infoView && (
          <aside className="unit-panel" onClick={(e) => e.stopPropagation()}>
            <div className="up-head" style={{ ["--cost-color" as string]: COST_COLORS[infoView.cost] }}>
              <div className="up-portrait">
                <Portrait name={infoView.name} url={infoView.portraitUrl} />
              </div>
              <div>
                <div className="up-name">{infoView.name}</div>
                <div className={`up-stars s${infoView.starLevel}`}>{"★".repeat(infoView.starLevel)}</div>
                <div className="up-cost">
                  <span className="coin" />
                  {infoView.cost}
                </div>
              </div>
            </div>
            <div className="up-traits">
              {infoView.traits.map((t) => (
                <span key={t} className="trait-chip" style={{ ["--trait" as string]: pack.traitColors?.[t] ?? "#777" }}>
                  <i />
                  {t}
                </span>
              ))}
            </div>
            <div className="up-row">Copies (1★ equivalent): {infoView.ownedCopies}</div>
            {selectedView && (
              <div className="up-actions">
                <button className="btn danger sm" onClick={() => sell(selectedView.instanceId)}>
                  Sell +{selectedView.sellValue} (E)
                </button>
                <button className="btn ghost sm" onClick={() => setSelected(null)}>
                  Deselect
                </button>
              </div>
            )}
            {!selectedView && <div className="up-row muted">Sells for {infoView.sellValue} · press E to sell</div>}
          </aside>
        )}
      </main>

      {/* SHOP DOCK */}
      <section
        ref={dockRef}
        className={`dock ${dragging ? "sell-mode" : ""}`}
        aria-label="Shop"
        onDragOver={(e) => dragging && e.preventDefault()}
        onDrop={(e) => {
          const id = e.dataTransfer.getData("text/plain");
          if (id) sell(id);
          setDragging(null);
        }}
      >
        {dragging && <div className="sell-overlay">Drop to sell · +{getUnitView(ctx, state, dragging)?.sellValue ?? 0} gold</div>}

        <div className="shop">
          <div className="shop-top">
            <div className="lvl-box" title={`${eco.xp}/${eco.xpToNext} XP`}>
              <div className="lvl-row">
                <span className="lvl">Lvl. {eco.level}</span>
                <span className="xptext">{eco.xpToNext ? `${eco.xp}/${eco.xpToNext}` : "MAX"}</span>
              </div>
              <XpSegments xp={eco.xp} xpToNext={eco.xpToNext} step={ctx.ruleset.xpPerPurchase} />
            </div>
            <div className="odds-wrap">
              <button className="odds-line" onClick={(e) => (e.stopPropagation(), setShowOdds((v) => !v))} aria-expanded={showOdds} title="Shop odds by cost">
                {eco.odds.map((o, i) => (
                  <span key={i} className={o === 0 ? "zero" : ""}>
                    <i style={{ background: COST_COLORS[i + 1] }} />
                    {o}%
                  </span>
                ))}
              </button>
              {showOdds && (
                <div className="odds-panel" onClick={(e) => e.stopPropagation()}>
                  <div className="op-title">Shop odds · Level {eco.level}</div>
                  <table>
                    <thead>
                      <tr>
                        <th>Cost</th>
                        <th>Odds</th>
                        <th>Pool left</th>
                      </tr>
                    </thead>
                    <tbody>
                      {eco.odds.map((o, i) => (
                        <tr key={i}>
                          <td>
                            <i className="cost-dot" style={{ background: COST_COLORS[i + 1] }} /> {i + 1} gold
                          </td>
                          <td>{o}%</td>
                          <td>
                            {pool[i + 1]?.remaining ?? 0}/{pool[i + 1]?.total ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {ctx.ruleset.isApproximation && <p className="hint">Training ruleset values.</p>}
                </div>
              )}
            </div>
            <div className={`gold-tab ${eco.atCap ? "cap" : ""}`} aria-live="polite" aria-label={eco.unlimitedGold ? "Unlimited gold" : `${eco.gold} gold`}>
              <span className="coin" />
              {eco.unlimitedGold ? "∞" : eco.gold}
            </div>
            <div className="streak" title="Hit streak: target appearances bought in a row (resets on a miss)">
              <span className="streak-ico">
                <IconFlame size={16} />
              </span>
              <span className="streak-n">{streak}</span>
            </div>
            <button
              className={`lock-btn ${eco.shopLocked ? "on" : ""}`}
              aria-pressed={eco.shopLocked}
              title="Lock shop. There are no rounds in the trainer, so the lock is cosmetic; rolling still refreshes the shop."
              onClick={(e) => (e.stopPropagation(), run({ type: eco.shopLocked ? "UNLOCK_SHOP" : "LOCK_SHOP" }))}
            >
              <IconLock size={15} open={!eco.shopLocked} />
            </button>
          </div>

          <div className="shop-body">
            <div className="shop-btns">
              <button
                className="sbtn xp"
                aria-disabled={!!eco.xpBlocked}
                title={eco.xpBlocked ? REASON_TEXT[eco.xpBlocked] : `Buy ${ctx.ruleset.xpPerPurchase} XP (F)`}
                onClick={(e) => (e.stopPropagation(), run({ type: "BUY_XP" }))}
              >
                <span className="sb-text">
                  <span className="sb-label">
                    Buy XP <kbd>F</kbd>
                  </span>
                  <span className="sb-cost">
                    <span className="coin" />
                    {eco.xpCost}
                  </span>
                </span>
                <span className="sb-icon">
                  <IconXpSolid size={22} />
                </span>
              </button>
              <button
                className="sbtn roll"
                aria-disabled={!!eco.rollBlocked}
                title={eco.rollBlocked ? REASON_TEXT[eco.rollBlocked] : "Refresh the shop (D)"}
                onClick={(e) => (e.stopPropagation(), run({ type: "ROLL_SHOP" }))}
              >
                <span className="sb-text">
                  <span className="sb-label">
                    Refresh <kbd>D</kbd>
                  </span>
                  <span className="sb-cost">
                    <span className="coin" />
                    {eco.rollCost}
                  </span>
                </span>
                <span className="sb-icon">
                  <IconRefresh size={22} />
                </span>
              </button>
            </div>
            <div className="shop-cards">
              {state.status === "READY" && cards.every((c) => !c.championId) ? (
                <p className="shop-wait">
                  The shop opens when the clock starts · press <b>Enter</b>
                </p>
              ) : (
                cards.map((c, i) => (
                  <ShopCard key={`${state.rollId}-${i}`} card={c} traitColors={pack.traitColors} traitIcons={pack.traitIcons} onBuy={(slot) => run({ type: "BUY_CHAMPION", slotIndex: slot })} />
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {state.status === "READY" && <ScoutPhase targets={targets.map((t) => t.name)} />}
      {viewedOp && <ViewingBanner op={viewedOp} onBack={() => setViewing(null)} />}

      {paused && (
        <div className="pause-overlay" onClick={(e) => e.stopPropagation()}>
          <div className="pause-box">
            <h2>Paused</h2>
            <button className="btn primary" onClick={() => run({ type: "RESUME" })}>
              Resume
            </button>
          </div>
        </div>
      )}

      {confirmExit && (
        <div className="pause-overlay" onClick={(e) => e.stopPropagation()}>
          <div className="pause-box">
            <h2>Quit session?</h2>
            <p>The session will be discarded and no results saved.</p>
            <div className="row-gap">
              <button
                className="btn danger"
                // Before the clock starts nothing is recorded yet: just leave (the engine only aborts running sessions).
                onClick={() => (useSession.getState().state?.status === "READY" ? useSession.getState().leaveToHome() : run({ type: "ABORT" }))}
              >
                Quit
              </button>
              <button className="btn ghost" onClick={() => setConfirmExit(false)}>
                Stay
              </button>
            </div>
          </div>
        </div>
      )}

      <Scoreboard
        ctx={ctx}
        state={state}
        bottom={view.dockH + 18}
        viewing={viewing}
        locked={!scouting}
        onView={(id) => {
          setViewing(id);
          setHovered(null);
          setSelected(null);
        }}
      />

      {showLog && <EventLog events={state.events} onClose={() => setShowLog(false)} />}

      <div className="toasts" aria-live="assertive">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.text}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Arena fills the whole screen (object-fit: cover). Overlay rects are % of the image, so they
 * stay aligned. If the bench would sit under the shop dock, the image is shifted up (never
 * exposing a gap at the bottom). Hex size is the largest that fits the board rect.
 */
function computeArenaLayout(W: number, H: number, dockH: number, cols: number, rows: number) {
  const enemyRows = ARENA_THEME.enemyRows;
  const totalRows = enemyRows + rows;
  if (!W || !H) return { left: 0, top: 0, width: 0, height: 0, hexW: 0, hexH: 0, enemyRows, totalRows };
  const height = Math.max(W / ARENA_THEME.aspect / H, 1) * H;
  const width = height * ARENA_THEME.aspect;
  const left = (W - width) / 2;
  let top = (H - height) / 2;
  const benchBottom = (ARENA_THEME.bench.top + ARENA_THEME.bench.height) / 100;
  const limit = H - dockH - 6;
  if (top + benchBottom * height > limit) top = Math.max(H - height, limit - benchBottom * height);
  // The full grid (enemy half + player half) exactly fills the board rect:
  // width = (cols + ½) hexes (alternate rows shift by ½), height = ¾·(rows−1) + 1 hexes.
  const bw = (ARENA_THEME.board.width / 100) * width;
  const bh = (ARENA_THEME.board.height / 100) * height;
  const hexW = bw / (cols + 0.5);
  const hexH = bh / (0.75 * (totalRows - 1) + 1);
  return { left, top, width, height, hexW, hexH, enemyRows, totalRows };
}

function EventLog({ events, onClose }: { events: TrainingEvent[]; onClose: () => void }) {
  const recent = events.slice(-80).reverse();
  return (
    <div className="event-log" onClick={(e) => e.stopPropagation()}>
      <div className="el-head">
        <b>Event log (dev)</b> <span>{events.length} events</span>
        <button className="btn ghost sm" onClick={onClose}>
          ✕
        </button>
      </div>
      <ol>
        {recent.map((e) => (
          <li key={e.id} className={`ev ev-${e.type}`}>
            <span className="ev-t">{(e.elapsedMs / 1000).toFixed(2)}s</span>
            <span className="ev-type">{e.type}</span>
            <span className="ev-d">
              {e.rollId != null && `r${e.rollId} `}
              {e.slotIndex != null && `s${e.slotIndex + 1} `}
              {e.championId ?? ""}
              {e.goldBefore != null && ` ${e.goldBefore}→${e.goldAfter}`}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * Scouting phase before the roll clock starts: a non-blocking bar so the player can look at the
 * opponents' arenas (click a player or press 1). The shop opens when it runs out.
 */
function ScoutPhase({ targets }: { targets: string[] }) {
  const end = useSession((s) => s.countdownEnd);
  const beginRun = useSession((s) => s.beginRun);
  const leaveToHome = useSession((s) => s.leaveToHome);
  const images = useSession((s) => s.images);
  const [left, setLeft] = useState(() => (end ? end - performance.now() : 0));

  useEffect(() => {
    if (end == null) return;
    let raf = 0;
    const tick = () => {
      const ms = end - performance.now();
      // When time is up, still wait for the likely shop art (at most 20 s) so rolls never stall on images.
      const { ready: artReady, done, total } = useSession.getState().images;
      const ready = artReady || total === 0 || done >= total || ms < -20000;
      if (ms <= 0 && ready) return beginRun();
      setLeft(ms);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [end, beginRun]);

  const sec = Math.max(0, Math.ceil(left / 1000));
  const waiting = left <= 0;
  useEffect(() => {
    if (end != null && !waiting && sec <= 3) sound.play("countdown");
  }, [sec, end, waiting]);
  const loading = images.total > 0 && !images.ready;

  if (end == null) return null;
  const total = START_COUNTDOWN_MS / 1000;
  return (
    <div className="scout-phase" role="timer" aria-live="polite" onClick={(e) => e.stopPropagation()}>
      <div className="sp-main">
        <div className="sp-text">
          <strong>{waiting ? "Loading champion art…" : "Scout your opponents"}</strong>
          <span>
            Click a player or press <kbd>1</kbd> to view their board · Targets: <b>{targets.join(", ")}</b>
          </span>
        </div>
        <div className={`sp-sec ${sec <= 3 && !waiting ? "soon" : ""}`}>{waiting ? "…" : sec}</div>
        <div className="sp-actions">
          <button className="btn primary sm" onClick={beginRun}>
            Start rolling <kbd>Enter</kbd>
          </button>
          <button className="btn ghost sm" onClick={leaveToHome}>
            Cancel
          </button>
        </div>
      </div>
      <div className="sp-bar">
        <div style={{ width: `${Math.max(0, Math.min(1, left / 1000 / total)) * 100}%` }} />
      </div>
      {loading && (
        <div className="sp-load">
          Loading images {images.done}/{images.total}
        </div>
      )}
      <p className="sp-legal">
        All champion artwork, icons and sounds belong to Riot Games. Roll Trainer is a free, fan-made practice tool, not endorsed by or affiliated with Riot Games. For the
        real experience, play{" "}
        <a href="https://teamfighttactics.leagueoflegends.com/" target="_blank" rel="noreferrer">
          Teamfight Tactics
        </a>
        .
      </p>
    </div>
  );
}

/** Banner shown while looking at an opponent's arena. */
function ViewingBanner({ op, onBack }: { op: Opponent; onBack: () => void }) {
  return (
    <div className="viewing-banner" onClick={(e) => e.stopPropagation()}>
      <span>
        Viewing <b>{op.name}</b> · Lv {op.level}
        {op.trait ? ` · ${op.trait}` : ""}
        {op.rolling ? " · rolling" : ""} · {op.shop.filter(Boolean).length} hidden in shop
      </span>
      <button className="btn sm" onClick={onBack}>
        Back to my board <kbd>Esc</kbd>
      </button>
    </div>
  );
}

/** Read-only unit token (opponent boards). */
function StaticUnit({ ctx, unit }: { ctx: EngineContext; unit: OpponentUnit }) {
  const def = ctx.champions.get(unit.championId);
  return (
    <div className={`unit static star-${unit.star}`} style={{ ["--cost-color" as string]: COST_COLORS[def?.cost ?? 1] }} title={`${def?.name ?? unit.championId} ${"★".repeat(unit.star)}`}>
      <div className="unit-stars">{"★".repeat(unit.star)}</div>
      <div className="unit-portrait">
        <Portrait name={def?.name ?? unit.championId} url={def?.portraitUrl} />
      </div>
    </div>
  );
}

/**
 * Bots have no positions of their own: lay their board out like a typical formation — front
 * line first, then the back row, centre columns outwards. Deterministic per board.
 */
function placeOpponentBoard(op: Opponent, cols: number, rows: number): (OpponentUnit | null)[] {
  const cells: (OpponentUnit | null)[] = Array(cols * rows).fill(null);
  const centreOut = Array.from({ length: cols }, (_, i) => i).sort((a, b) => Math.abs(a - (cols - 1) / 2) - Math.abs(b - (cols - 1) / 2) || a - b);
  const rowOrder = [0, rows - 1, 1, rows - 2].filter((r, i, a) => r >= 0 && r < rows && a.indexOf(r) === i);
  const order = rowOrder.flatMap((r) => centreOut.map((c) => r * cols + c));
  op.board.forEach((u, i) => {
    if (i < order.length) cells[order[i]] = u;
  });
  return cells;
}

function MuteButton() {
  const { muted } = useAudioSettings();
  return (
    <button
      className={`icon-btn ${muted ? "off" : ""}`}
      title={muted ? "Unmute (M)" : "Mute (M)"}
      aria-pressed={muted}
      onClick={(e) => (e.stopPropagation(), sound.update({ muted: !muted }))}
    >
      <IconVolume size={15} muted={muted} />
    </button>
  );
}

/** XP bar split into one segment per XP purchase needed for the next level. */
function XpSegments({ xp, xpToNext, step }: { xp: number; xpToNext: number; step: number }) {
  if (!xpToNext) {
    return (
      <div className="xpsegs max">
        <i style={{ ["--fill" as string]: 1 }} />
      </div>
    );
  }
  const n = Math.max(1, Math.ceil(xpToNext / step));
  return (
    <div className="xpsegs">
      {Array.from({ length: n }, (_, i) => {
        const lo = i * step;
        const size = Math.min(step, xpToNext - lo);
        const fill = Math.max(0, Math.min(1, (xp - lo) / size));
        return <i key={i} style={{ ["--fill" as string]: fill }} />;
      })}
    </div>
  );
}
