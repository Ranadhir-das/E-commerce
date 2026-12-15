import { useId, type ReactNode } from "react";

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  isRowHeader?: boolean;
  align?: "left" | "right";
}

export function ResponsiveTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  emptyMessage = "No records available.",
}: {
  caption: string;
  columns: readonly TableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T, index: number) => string;
  emptyMessage?: string;
}) {
  const captionId = useId();

  if (rows.length === 0) {
    return (
      <div className="rounded-[6px] border border-[#E4DCC8] bg-white px-5 py-8 text-center text-sm text-[#525951]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="sasa-table-region"
    >
      <table className="sasa-table">
        <caption
          id={captionId}
          className="border-b border-[#E4DCC8] bg-[#FBF9F4] px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.12em] text-[#525951]"
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={col.align === "right" ? "text-right" : undefined}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={rowKey(row, idx)}>
              {columns.map((col) =>
                col.isRowHeader ? (
                  <th
                    key={col.key}
                    scope="row"
                    data-label={col.header}
                    className="font-medium text-[#292D28]"
                  >
                    {col.render(row)}
                  </th>
                ) : (
                  <td
                    key={col.key}
                    data-label={col.header}
                    className={col.align === "right" ? "sm:text-right" : undefined}
                  >
                    {col.render(row)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
