import type { EngineContext, GameState, Opponent } from "../../../domain/game/types";
import { IconRefresh } from "../../../shared/components/Icons";
import { Portrait } from "../../../shared/components/Portrait";

export interface Row {
  id: string;
  name: string;
  hp: number;
  avatarId: string;
  isYou: boolean;
  rolling: boolean;
  op?: Opponent;
}

/** Players in scoreboard order (highest HP first). "you" is the player. */
export function playerRows(ctx: EngineContext, state: GameState): Row[] {
  return [
    ...state.opponents.map((op) => ({ id: op.id, name: op.name, hp: op.hp, avatarId: op.avatarId, isYou: false, rolling: op.rolling, op })),
    { id: "you", name: "You", hp: state.playerHp, avatarId: ctx.scenario.targetChampionIds[0] ?? "", isYou: true, rolling: false },
  ].sort((a, b) => b.hp - a.hp || (a.isYou ? 1 : -1));
}

/** Right-side list of the 8 players, sorted by HP. Click a player to view their arena. */
export function Scoreboard({
  ctx,
  state,
  bottom,
  viewing,
  locked,
  onView,
}: {
  ctx: EngineContext;
  state: GameState;
  bottom: number;
  viewing: string | null;
  /** After the scouting phase the board can't be switched. */
  locked: boolean;
  onView: (id: string | null) => void;
}) {
  if (!state.opponents.length) return null;
  const rows = playerRows(ctx, state);
  const current = viewing ?? "you";

  return (
    <>
      <aside className={`scoreboard ${locked ? "locked" : ""}`} style={{ bottom }} aria-label="Players" onClick={(e) => e.stopPropagation()}>
        <ol>
          {rows.map((r, i) => {
            const def = ctx.champions.get(r.avatarId);
            return (
              <li key={r.id} className={`sb-row ${r.isYou ? "you" : ""} ${current === r.id ? "on" : ""}`}>
                <button
                  type="button"
                  aria-pressed={current === r.id}
                  disabled={locked}
                  onClick={() => onView(r.isYou ? null : r.id)}
                  title={
                    locked
                      ? `${r.isYou ? "You" : r.name} · scouting is over`
                      : r.isYou
                        ? "Your board (Esc)"
                        : `${r.name} · Lv ${r.op!.level}${r.rolling ? " · rolling" : ""} — view their board (1 = next player)`
                  }
                >
                  <span className="sb-rank">{i + 1}</span>
                  {!r.isYou && <span className="sb-name">{r.name}</span>}
                  <span className="sb-hp">{r.hp}</span>
                  <span className="sb-avatar" style={{ ["--hp" as string]: r.hp }}>
                    <span className="sb-face">
                      <Portrait name={def?.name ?? r.name} url={def?.portraitUrl} />
                    </span>
                    {r.rolling && (
                      <span className="sb-rolling" aria-label="Rolling">
                        <IconRefresh size={11} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </aside>

    </>
  );
}
