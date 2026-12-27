import type { ColumnDef } from "@tanstack/react-table";
import React, { useMemo, useState } from "react";
import type { components } from "../../api/schema";
import { LedgerTable } from "../common/LedgerTable";
import { Money } from "../money/Money";
import { Badge, Card } from "../ui";
import { ChevronDown } from "../ui/icons";

type LookThroughResponse = components["schemas"]["LookThroughResponse"];
type UnderlyingStockDto = components["schemas"]["UnderlyingStockDto"];

/** Searchable Look-through Underlying Companies. */
export const UnderlyingStocksTable: React.FC<{ data: LookThroughResponse; privacy: boolean }> = ({ data, privacy }) => {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // Without a real ISIN, two companies can share a name, or a code we can't read (the API keeps that
  // code in `isin` and sets `no_isin`). Their place in the list tells them apart.
  const rowKey = (r: UnderlyingStockDto) =>
    r.isin && !r.no_isin ? r.isin : `no-isin-${data.underlying_stocks.indexOf(r)}`;

  const stockColumns = useMemo<ColumnDef<UnderlyingStockDto, unknown>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Company",
        cell: ({ row }) => {
          const sources = row.original.sources ?? [];
          const isExpanded = expandedKey === rowKey(row.original) && sources.length > 0;
          const country =
            row.original.country && row.original.country !== "Unknown"
              ? row.original.country
              : null;
          return (
            <div className="flex items-start gap-1.5">
              {sources.length > 0 && (
                <ChevronDown
                  aria-hidden
                  className={`size-3.5 mt-1 shrink-0 text-ink-muted motion-slide motion-reduce:transition-none ${
                    isExpanded ? "rotate-180" : "-rotate-90"
                  }`}
                />
              )}
              <div>
                <div className="font-semibold">{row.original.name}</div>
                <div className="text-xs text-ink-muted">
                  <span className="font-mono-code">{row.original.isin ?? "No ISIN"}</span>
                  {country && <span> · {country}</span>}
                </div>
                {row.original.note && (
                  <div className="text-xs text-warning leading-snug max-w-[260px]">
                    {row.original.note}
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        id: "sector_cap",
        accessorFn: (r) => `${r.sector} · ${r.market_cap}`,
        header: "Sector / Cap",
        cell: ({ row }) => (
          <span className="text-sm text-ink-muted">
            {row.original.sector} · {row.original.market_cap}
          </span>
        ),
      },
      {
        id: "direct_pct",
        accessorFn: (r) => Number(r.direct_pct),
        header: "Direct %",
        cell: ({ row }) => `${row.original.direct_pct}%`,
      },
      {
        id: "fund_pct",
        accessorFn: (r) => Number(r.fund_pct),
        header: "Via funds & ETFs %",
        cell: ({ row }) => `${row.original.fund_pct}%`,
      },
      {
        id: "total_pct",
        accessorFn: (r) => Number(r.total_pct),
        header: "Total % of companies",
        cell: ({ row }) => {
          const dPct = Number(row.original.direct_pct || 0);
          const fPct = Number(row.original.fund_pct || 0);
          const tot = Math.max(0.1, dPct + fPct);
          return (
            <div className="inline-flex items-center justify-end gap-2">
              <div
                className="w-12 h-1.5 rounded-full bg-surface-track overflow-hidden hidden sm:flex"
                title={`Direct ${dPct}% · Via funds & ETFs ${fPct}%`}
              >
                <div
                  style={{ width: `${(dPct / tot) * 100}%`, backgroundColor: "var(--cv-accent)" }}
                />
                <div
                  style={{ width: `${(fPct / tot) * 100}%`, backgroundColor: "var(--cv-chart-compare)" }}
                />
              </div>
              <span className="font-semibold">{row.original.total_pct}%</span>
            </div>
          );
        },
      },
      {
        id: "total_value",
        accessorFn: (r) => Number(r.total_value),
        header: "Total Value",
        cell: ({ row }) => <Money value={row.original.total_value} privacy={privacy} />,
      },
      {
        id: "via_names",
        accessorFn: (r) => (r.via_names.length > 0 ? r.via_names.join(", ") : "Direct only"),
        header: "Held via funds / ETFs",
        cell: ({ row }) => {
          const text =
            row.original.via_names.length > 0 ? row.original.via_names.join(", ") : "Direct only";
          return (
            <span
              title={text}
              className="text-xs text-ink-muted max-w-[240px] truncate block"
            >
              {text}
            </span>
          );
        },
      },
    ],
    [data.underlying_stocks, expandedKey, privacy]
  );

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          True Underlying Company Exposure ({data.underlying_stocks.length} companies)
        </h2>
        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="hidden md:inline-flex items-center gap-1">
            <span className="w-2.5 h-2 rounded-swatch bg-chart-main" /> Direct
          </span>
          <span className="hidden md:inline-flex items-center gap-1">
            <span className="w-2.5 h-2 rounded-swatch bg-chart-compare" /> Via funds &amp; ETFs
          </span>
          <span>% of {data.stock_pct_base}</span>
        </div>
      </div>

      <LedgerTable
        data={data.underlying_stocks}
        columns={stockColumns}
        searchPlaceholder="Search company, ISIN, sector, or fund…"
        numericColumnIds={["direct_pct", "fund_pct", "total_pct", "total_value"]}
        getRowId={rowKey}
        onRowClick={(r) => {
          if ((r.sources ?? []).length === 0) return;
          const key = rowKey(r);
          setExpandedKey((prev) => (prev === key ? null : key));
        }}
        isRowExpanded={(r) => expandedKey === rowKey(r) && (r.sources ?? []).length > 0}
        renderExpandedRow={(r) => (
          <div className="py-2 px-3 space-y-1.5" data-testid="company-source-breakdown">
            <div className="text-xs label-case tracking-wider font-semibold text-ink-muted">
              Exposure breakdown for {r.name}
            </div>
            <ul className="space-y-1 text-sm">
              {(r.sources ?? []).map((s, idx) => (
                <li
                  key={`${s.source_kind}-${s.instrument_id ?? s.name}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {s.source_kind === "direct" ? (
                      <Badge tone="accent">Direct holding</Badge>
                    ) : (
                      <span className="text-ink truncate">{s.name}</span>
                    )}
                    {s.source_kind === "direct" && s.name !== r.name && (
                      <span className="text-ink-muted text-xs truncate">{s.name}</span>
                    )}
                  </div>
                  <div className="shrink-0 tabular-nums whitespace-nowrap">
                    <span className="font-semibold">
                      <Money value={s.value} privacy={privacy} decimals={2} />
                    </span>
                    <span className="text-xs text-ink-muted">
                      {" "}
                      ({s.pct_of_company}% of exposure)
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        renderCards={(rows) => (
          <Card className="divide-y divide-rule" data-testid="underlying-companies-cards">
            {rows.length === 0 ? (
              <div className="p-4 text-center text-sm text-ink-muted">No matching records.</div>
            ) : (
              rows.map((r) => {
                const sources = r.sources ?? [];
                const country =
                  r.country && r.country !== "Unknown" ? r.country : null;
                return (
                  <article key={rowKey(r)} className="px-3 py-2.5 text-sm">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3 font-semibold">
                            <span className="min-w-0 break-words">{r.name}</span>
                            <span className="shrink-0 tabular-nums">{r.total_pct}%</span>
                          </div>
                          {/* Two long figures wrap instead of running past the edge. */}
                          <div className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-ink-muted">
                            <span>
                              {r.via_names.length > 0
                                ? `${Number(r.direct_pct) > 0 ? `${r.direct_pct}% direct · ` : ""}${r.fund_pct}% via funds`
                                : "Direct only"}
                            </span>
                            <span className="ml-auto">
                              <Money value={r.total_value} privacy={privacy} />
                            </span>
                          </div>
                        </div>
                        <ChevronDown
                          aria-hidden
                          className="size-3.5 shrink-0 text-ink-muted motion-slide motion-reduce:transition-none [details[open]>summary>&]:rotate-180"
                        />
                      </summary>
                      <div className="mt-2 space-y-1 text-xs text-ink-muted">
                        <div>
                          {r.sector} · {r.market_cap}
                          {country && ` · ${country}`}
                          {r.isin && <span className="font-mono-code"> · {r.isin}</span>}
                        </div>
                        {sources.length > 0 ? (
                          <ul className="space-y-0.5 pt-1 text-ink">
                            {sources.map((s, idx) => (
                              <li
                                key={`${s.source_kind}-${s.instrument_id ?? s.name}-${idx}`}
                                className="flex items-baseline justify-between gap-2"
                              >
                                <span className="min-w-0 truncate">
                                  {s.source_kind === "direct" ? "Direct holding" : s.name}
                                </span>
                                <span className="shrink-0 tabular-nums whitespace-nowrap">
                                  <Money value={s.value} privacy={privacy} decimals={2} />{" "}
                                  <span className="text-ink-muted">({s.pct_of_company}%)</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          r.via_names.length > 0 && <div>Through {r.via_names.join(", ")}</div>
                        )}
                      </div>
                    </details>
                    {r.note && <div className="mt-1 text-xs text-warning leading-snug">{r.note}</div>}
                  </article>
                );
              })
            )}
          </Card>
        )}
      />
    </section>
  );
};
