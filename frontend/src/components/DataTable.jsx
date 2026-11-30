import { useEffect, useRef } from "react";

function alignClass(align) {
  if (align === "right") return "!text-right";
  if (align === "center") return "!text-center";
  return "text-left";
}

/**
 * Shared table presentation with loading, empty and error states.
 * Desktop renders a semantic table; small screens render one card per row.
 *
 * columns: [{ key, header, render?, align?, mobileHidden?, className? }]
 * rowKey: property name or function returning a stable value.
 */
export default function DataTable({
  columns,
  rows = [],
  rowKey = "id",
  caption,
  loading = false,
  error = "",
  emptyState = "No records found.",
  selectable = false,
  selectedKeys = [],
  onSelectionChange,
  selectionLabel = "row",
  primaryKey,
  onRetry,
}) {
  const selectAllRef = useRef(null);
  const keyOf = typeof rowKey === "function" ? rowKey : (row) => row?.[rowKey];
  const selected = new Set(selectedKeys.map(String));
  const visibleKeys = rows.map((row) => String(keyOf(row)));
  const allSelected = visibleKeys.length > 0 && visibleKeys.every((key) => selected.has(key));
  const someSelected = visibleKeys.some((key) => selected.has(key));
  const primary = primaryKey || columns[0]?.key;
  const primaryColumn = columns.find((column) => column.key === primary) || columns[0];

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected && !allSelected;
  }, [someSelected, allSelected]);

  function toggleAll() {
    if (!onSelectionChange) return;
    const next = new Set(selected);
    if (allSelected) visibleKeys.forEach((key) => next.delete(key));
    else visibleKeys.forEach((key) => next.add(key));
    onSelectionChange(Array.from(next));
  }

  function toggleRow(row) {
    if (!onSelectionChange) return;
    const key = String(keyOf(row));
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onSelectionChange(Array.from(next));
  }

  if (loading) {
    return (
      <div className="empty-state" role="status" aria-live="polite">
        Loading records…
      </div>
    );
  }

  if (error) {
    return (
      <div className="m-4 rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-5 text-sm text-rose-200" role="alert">
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="secondary-button mt-3 !px-3 !py-2 text-xs" onClick={onRetry}>
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="empty-state" role="status">
        <div>{emptyState}</div>
      </div>
    );
  }

  return (
    <div>
      <div className="hidden overflow-x-auto md:block">
        <table className="data-table w-full text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {selectable && (
                <th scope="col" className="w-12">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    className="h-4 w-4 accent-cyan-400"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label={`Select all ${selectionLabel}s on this page`}
                  />
                </th>
              )}
              {columns.map((column) => (
                <th key={column.key} scope="col" className={`${alignClass(column.align)} ${column.className || ""}`.trim()}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={keyOf(row)} className="table-row-hover">
                {selectable && (
                  <td className="w-12">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-cyan-400"
                      checked={selected.has(String(keyOf(row)))}
                      onChange={() => toggleRow(row)}
                      aria-label={`Select ${selectionLabel} ${keyOf(row)}`}
                    />
                  </td>
                )}
                {columns.map((column) => (
                  <td key={column.key} className={`${alignClass(column.align)} ${column.className || ""}`.trim()}>
                    {column.render ? column.render(row) : row[column.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-white/[0.07] md:hidden">
        {rows.map((row) => (
          <li key={keyOf(row)} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">{primaryColumn?.header}</p>
                <div className="mt-1 break-words text-sm font-semibold text-white">
                  {primaryColumn?.render ? primaryColumn.render(row) : row[primaryColumn?.key] ?? "—"}
                </div>
              </div>
              {selectable && (
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0 accent-cyan-400"
                  checked={selected.has(String(keyOf(row)))}
                  onChange={() => toggleRow(row)}
                  aria-label={`Select ${selectionLabel} ${keyOf(row)}`}
                />
              )}
            </div>
            <dl className="mt-3 space-y-2">
              {columns
                .filter((column) => column.key !== primary && !column.mobileHidden)
                .map((column) => (
                  <div key={column.key} className="flex items-start justify-between gap-4 text-sm">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{column.header}</dt>
                    <dd className="min-w-0 break-words text-right text-slate-200">
                      {column.render ? column.render(row) : row[column.key] ?? "—"}
                    </dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
