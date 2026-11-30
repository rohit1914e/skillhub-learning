/**
 * Horizontal bars for one measure across a short list (funnel stages, lessons,
 * rating counts). Plain HTML: every row carries its number as text, so the bar is
 * never the only encoding, and it reads as a table to assistive technology.
 */
export function MeterList({
  rows,
  max,
  color = "#3fa874",
  label,
  valueLabel = (v: number) => String(v),
}: {
  rows: { key: string; label: React.ReactNode; value: number; note?: string }[];
  max?: number;
  color?: string;
  label: string;
  valueLabel?: (v: number) => string;
}) {
  const top = Math.max(1, max ?? Math.max(...rows.map((r) => r.value), 0));
  return (
    <table className="w-full text-sm">
      <caption className="sr-only">{label}</caption>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="align-middle">
            <th scope="row" className="w-[40%] py-1.5 pr-3 text-left font-normal">
              <span className="line-clamp-2">{r.label}</span>
            </th>
            <td className="py-1.5">
              <span className="block h-2.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <span className="block h-full rounded-full" style={{ width: `${(r.value / top) * 100}%`, background: color, minWidth: r.value > 0 ? 4 : 0 }} />
              </span>
            </td>
            <td className="w-24 py-1.5 pl-3 text-right tabular">
              {valueLabel(r.value)}
              {r.note && <span className="block text-xs text-muted-foreground">{r.note}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
