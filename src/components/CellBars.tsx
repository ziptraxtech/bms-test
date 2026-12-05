import { cx } from "./ui";

/** Per-cell voltage bars. Outliers (over 15 mV from the median) are drawn in red. */
export function CellBars({ cells, outliers = [] }: { cells: number[]; outliers?: boolean[] }) {
  if (!cells.length) return null;
  const max = Math.max(...cells), min = Math.min(...cells);
  const range = Math.max(0.02, max - min);
  return (
    <figure>
      <div className="flex h-28 items-end gap-1" role="img" aria-label={`${cells.length} cell voltages from ${min.toFixed(3)} to ${max.toFixed(3)} volts`}>
        {cells.map((c, i) => (
          <div key={i} title={`Cell ${i + 1}: ${c.toFixed(3)} V`}
            className={cx("min-w-1 flex-1 rounded-t-sm", outliers[i] ? "bg-fail" : "bg-cobalt-500")}
            style={{ height: `${20 + (80 * (c - min + range * 0.1)) / (range * 1.1)}%` }} />
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-[13px] text-muted tabular-nums">
        <span>Cell 1</span><span>{min.toFixed(3)}–{max.toFixed(3)} V · {Math.round((max - min) * 1000)} mV spread</span><span>Cell {cells.length}</span>
      </figcaption>
    </figure>
  );
}
