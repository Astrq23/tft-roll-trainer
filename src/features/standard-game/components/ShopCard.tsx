import type { ShopCardViewModel } from "../../../domain/game/selectors";
import { sound } from "../../../shared/audio/sound";
import { Portrait } from "../../../shared/components/Portrait";
import { COST_COLORS, REASON_TEXT } from "../../../shared/utils/format";

interface Props {
  card: ShopCardViewModel;
  traitColors?: Record<string, string>;
  traitIcons?: Record<string, string>;
  onBuy: (slotIndex: number) => void;
}

export function ShopCard({ card, traitColors, traitIcons, onBuy }: Props) {
  if (!card.championId || card.isPurchased) {
    return (
      <div className={`shop-card empty ${card.isPurchased ? "purchased" : ""}`} aria-label={card.isPurchased ? "Purchased" : "Empty slot"}>
      </div>
    );
  }
  const p = card.upgradePreview;
  const color = COST_COLORS[card.cost] ?? "#999";
  const disabled = !card.canPurchase;
  const reasonText = card.blockedReason
    ? card.blockedReason === "INSUFFICIENT_GOLD"
      ? `Need ${card.goldShort} more gold`
      : REASON_TEXT[card.blockedReason]
    : undefined;

  const classes = ["shop-card", `cost-${card.cost}`];
  if (card.isTarget) classes.push("target");
  if (disabled) classes.push("disabled");
  if (p?.willUpgrade) classes.push("upgrade-ready");

  return (
    <button
      type="button"
      className={classes.join(" ")}
      style={{ ["--cost-color" as string]: color }}
      aria-disabled={disabled}
      aria-label={`${card.name}, ${card.cost} gold${card.isTarget ? ", target" : ""}${p?.message ? ". " + p.message : ""}${reasonText ? ". " + reasonText : ""}`}
      onClick={() => onBuy(card.slotIndex)}
      onMouseEnter={() => !disabled && sound.play("hover")}
    >
      <div className="card-art">
        <Portrait name={card.name} url={card.splashUrl ?? card.portraitUrl} />
        <ul className="card-traits">
          {card.traits.map((t) => (
            <li key={t} style={{ ["--trait" as string]: traitColors?.[t] ?? "#777" }}>
              {traitIcons?.[t] ? <img src={traitIcons[t]} alt="" className="trait-icon" /> : <i />}
              {t}
            </li>
          ))}
        </ul>
        {p?.willUpgrade && (
          <span className={`upgrade-badge star-${p.resultingStarLevel}`} title={p.message}>
            {"★".repeat(p.resultingStarLevel ?? 2)}
          </span>
        )}
        {!p?.willUpgrade && p?.progressLabel && <span className="progress-badge">{p.progressLabel}</span>}
        {card.isTarget && <span className="target-flag">Target</span>}
      </div>
      <div className="card-footer">
        <span className="card-name">{card.name}</span>
        <span className="card-cost">
          <span className="coin" aria-hidden />
          {card.cost}
        </span>
      </div>
      {reasonText && (
        <span className="blocked-reason">
          {reasonText}
        </span>
      )}
      <div className="tooltip" role="tooltip">
        <strong>{card.name}</strong> · {card.cost} gold
        <div className="tt-traits">{card.traits.join(" · ")}</div>
        <div>Owned: {p?.ownedCopies ?? 0} copies (1★ equivalent)</div>
        {p?.message && <div className="tt-upgrade">{p.message}</div>}
        {reasonText && <div className="tt-block">Can't buy: {reasonText}</div>}
      </div>
    </button>
  );
}
