import React, { useMemo, useState } from "react";
import type { components } from "../../api/schema";
import { Money } from "../money/Money";
import { Card, Select } from "../ui";

type LookThroughResponse = components["schemas"]["LookThroughResponse"];

/** Per-fund / per-ETF interactive drill-down showing top holdings and sector mix. */
export const FundDrilldown: React.FC<{ data: LookThroughResponse; privacy: boolean }> = ({
  data,
  privacy,
}) => {
  const fundsWithDetails = useMemo(
    () => data.funds.filter((f) => (f.top_holdings ?? []).length > 0),
    [data.funds]
  );

  const [selectedId, setSelectedId] = useState<string>("");

  const activeFund = useMemo(() => {
    if (fundsWithDetails.length === 0) return null;
    return (
      fundsWithDetails.find((f) => String(f.instrument_id) === selectedId) ??
      fundsWithDetails[0]
    );
  }, [fundsWithDetails, selectedId]);

  if (!activeFund) return null;

  const topHoldings = (activeFund.top_holdings ?? []).slice(0, 15);
  const maxWeight = Math.max(
    0.1,
    ...topHoldings.map((h) => Number(h.weight_pct || 0))
  );
  const sectors = (activeFund.sector_breakdown ?? []).slice(0, 8);
  const maxSectorPct = Math.max(
    0.1,
    ...sectors.map((s) => Number(s.pct || 0))
  );

  return (
    <Card
      as="section"
      className="p-4 space-y-4"
      aria-label="Inside each fund and ETF"
      data-testid="fund-drilldown"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <h2 className="text-lg font-semibold">Inside each fund &amp; ETF</h2>
          <p className="text-sm text-ink-muted">
            {activeFund.stocks_count}{" "}
            {activeFund.stocks_count === 1 ? "company" : "companies"} · Disclosure{" "}
            <span className="font-mono-figure">
              {activeFund.disclosure_month ?? "—"}
            </span>{" "}
            · Your stake{" "}
            <span className="font-semibold text-ink">
              <Money value={activeFund.market_value} privacy={privacy} decimals={2} />
            </span>
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[260px] sm:max-w-md">
          <Select
            label="Select fund or ETF to inspect"
            value={String(activeFund.instrument_id)}
            onValueChange={setSelectedId}
            options={fundsWithDetails.map((f) => ({
              value: String(f.instrument_id),
              label: f.name,
              hint: `${f.disclosure_month ?? "—"} · ${f.stocks_count} ${
                f.stocks_count === 1 ? "company" : "companies"
              }`,
            }))}
            className="w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-2.5 min-w-0">
          <h3 className="text-xs label-case tracking-wider font-semibold text-ink-muted">
            Top holdings ({topHoldings.length})
          </h3>
          <div className="space-y-2">
            {topHoldings.map((h, idx) => {
              const pctNum = Number(h.weight_pct || 0);
              const barPct = Math.min(100, Math.max(0, (pctNum / maxWeight) * 100));
              const subtitle = [
                h.isin,
                h.country && h.country !== "Unknown" ? h.country : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <div
                  key={`${h.isin ?? h.name}-${idx}`}
                  className="space-y-1 min-w-0"
                >
                  <div className="flex items-baseline justify-between gap-2 text-sm min-w-0">
                    <div className="min-w-0 truncate" title={h.name}>
                      <span className="font-semibold">{h.name}</span>
                      {subtitle && (
                        <span className="ml-1.5 text-xs text-ink-muted font-mono-code">
                          {subtitle}
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 tabular-nums text-xs sm:text-sm whitespace-nowrap">
                      <span className="font-semibold">{h.weight_pct}%</span>
                      <span className="text-ink-muted">
                        {" "}
                        · <Money value={h.value} privacy={privacy} />
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-surface-track overflow-hidden">
                    <div
                      className="h-full bg-chart-main"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2.5 min-w-0">
          <h3 className="text-xs label-case tracking-wider font-semibold text-ink-muted">
            Sector mix ({sectors.length})
          </h3>
          {sectors.length === 0 ? (
            <p className="text-sm text-ink-muted">No sector classification disclosed.</p>
          ) : (
            <div className="space-y-2">
              {sectors.map((s) => {
                const pctNum = Number(s.pct || 0);
                const barPct = Math.min(100, Math.max(0, (pctNum / maxSectorPct) * 100));
                return (
                  <div key={s.label} className="space-y-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2 text-sm min-w-0">
                      <span className="min-w-0 truncate font-medium" title={s.label}>
                        {s.label}
                      </span>
                      <div className="shrink-0 tabular-nums text-xs sm:text-sm whitespace-nowrap">
                        <span className="font-semibold">{s.pct}%</span>
                        <span className="text-ink-muted">
                          {" "}
                          · <Money value={s.value} privacy={privacy} />
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-track overflow-hidden">
                      <div
                        className="h-full bg-chart-compare"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
