import type { UnitViewModel } from "../../../domain/game/selectors";
import { Portrait } from "../../../shared/components/Portrait";
import { COST_COLORS } from "../../../shared/utils/format";

interface Props {
  unit: UnitViewModel;
  selected: boolean;
  onSelect: () => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  location: string;
  onHover?: (hovering: boolean) => void;
}

export function UnitToken({ unit, selected, onSelect, onDragStart, onDragEnd, location, onHover }: Props) {
  return (
    <div
      className={`unit star-${unit.starLevel} ${selected ? "selected" : ""} ${unit.isTarget ? "target" : ""}`}
      style={{ ["--cost-color" as string]: COST_COLORS[unit.cost] }}
      draggable
      tabIndex={0}
      role="button"
      aria-pressed={selected}
      aria-label={`${unit.name} ${unit.starLevel} sao, ${location}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", unit.instanceId);
        e.dataTransfer.effectAllowed = "move";
        onDragStart(unit.instanceId);
      }}
      onDragEnd={onDragEnd}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onFocus={() => onHover?.(true)}
      onBlur={() => onHover?.(false)}
    >
      <div className="unit-portrait">
        <Portrait name={unit.name} url={unit.portraitUrl} />
      </div>
      <div className="unit-stars" aria-hidden>
        {"★".repeat(unit.starLevel)}
      </div>
    </div>
  );
}
