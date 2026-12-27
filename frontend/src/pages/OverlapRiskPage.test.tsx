import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { components } from "../api/schema";
import { pickOption } from "../test/select";
import { OverlapRiskPage } from "./OverlapRiskPage";

vi.mock("../charts/LedgerChart", () => ({
  LedgerChart: ({ title }: { title: string }) => <div data-testid="ledger-chart">{title}</div>,
}));

type LookThroughResponse = components["schemas"]["LookThroughResponse"];
type PlanAuditRowDto = components["schemas"]["PlanAuditRowDto"];

const fund = (instrument_id: number, plan_type: string, market_value: string | null): PlanAuditRowDto => ({
  instrument_id,
  scheme_name: `Sample Fund ${instrument_id}`,
  isin: null,
  plan_type,
  market_value,
  ter: null,
  regular_ter: null,
  direct_ter: null,
  ter_date: null,
  estimated_annual_drag: null,
  cost_note: null,
});

function lookThrough(plan: Partial<LookThroughResponse>): LookThroughResponse {
  return {
    base_description: "",
    coverage_description: "",
    stock_pct_base: "",
    total_value: "1000.00",
    covered_value: "0.00",
    uncovered_value: "1000.00",
    coverage_pct: "0.0",
    not_in_shares_value: "0.00",
    coverage_quality: { state: "exact", label: "Exact", note: null, link_path: null, reasons: [] },
    effective_stocks: null,
    top_10_concentration_pct: null,
    underlying_stocks: [],
    funds: [],
    uncovered_holdings: [],
    overlap_matrix: [],
    asset_allocation: [],
    sector_allocation: [],
    market_cap_allocation: [],
    country_allocation: [],
    region_allocation: [],
    plan_audit: [],
    regular_plan_value: "0.00",
    estimated_annual_commission_drag: null,
    all_direct: false,
    plan_audit_notes: [],
    expense_ratio_source: null,
    ...plan,
  };
}

const page = (plan: Partial<LookThroughResponse>) =>
  render(<OverlapRiskPage data={lookThrough(plan)} privacy={false} themeKey="light" />);

describe("OverlapRiskPage plan audit", () => {
  it("shows no yearly cost, what is unknown and which funds have no price", () => {
    page({
      plan_audit: [fund(1, "regular", null), fund(2, "unknown", "1000.00")],
      regular_plan_value: null,
      plan_audit_notes: ["Expense ratios are missing.", "1 fund has no price."],
    });

    expect(screen.queryByText(/All Direct|Switching|10-yr/)).toBeNull();
    expect(screen.getAllByText("Expense ratios are missing.")).toHaveLength(2);
    expect(screen.getByText("1 fund has no price.")).toBeTruthy();
    const unpriced = screen.getByRole("row", { name: /Sample Fund 1/ });
    expect(unpriced.textContent).toContain("Regular");
    expect(unpriced.textContent).not.toContain("₹");
    expect(screen.getByRole("row", { name: /Sample Fund 2/ }).textContent).toContain("Unknown");
  });

  it("shows a partial yearly cost with each fund's ratios, date, reason and the source", () => {
    page({
      plan_audit: [
        {
          ...fund(1, "regular", "100000.00"),
          ter: "1.2",
          regular_ter: "1.2",
          direct_ter: "0.6",
          ter_date: "2000-12-24",
          estimated_annual_drag: "600.00",
        },
        { ...fund(2, "regular", "5000.00"), cost_note: "No published expense ratio." },
      ],
      estimated_annual_commission_drag: "600.00",
      plan_audit_notes: ["The yearly extra cost leaves out 1 Regular fund. The table says why."],
      expense_ratio_source: {
        name: "Sample source",
        url: "https://example.com/ratios",
        oldest_date: "2000-12-24",
        newest_date: "2000-12-24",
      },
    });

    const known = screen.getByRole("row", { name: /Sample Fund 1/ });
    expect(known.textContent).toContain("1.2%");
    expect(known.textContent).toContain("0.6%");
    expect(known.textContent).toContain("24 Dec 2000");
    expect(known.textContent).toContain("₹600");
    const unknown = screen.getByRole("row", { name: /Sample Fund 2/ });
    expect(unknown.textContent).toContain("—");
    expect(unknown.textContent).toContain("No published expense ratio.");
    expect(screen.getAllByText(/leaves out 1 Regular fund/)).toHaveLength(2);
    const link = screen.getByRole("link", { name: "Sample source" });
    expect(link.getAttribute("href")).toBe("https://example.com/ratios");
    expect(link.getAttribute("rel")).toBe("noreferrer");
    expect(screen.queryByText(/All Direct/)).toBeNull();
  });

  it("says All Direct only when the figures say every fund is Direct", () => {
    page({
      plan_audit: [fund(1, "direct", "1000.00")],
      all_direct: true,
      estimated_annual_commission_drag: "0.00",
    });

    expect(screen.getByText(/All Direct/)).toBeTruthy();
  });

  it("shows a zero cost of equal ratios without calling the funds Direct", () => {
    page({
      plan_audit: [
        { ...fund(1, "regular", "1000.00"), regular_ter: "0.5", direct_ter: "0.5", estimated_annual_drag: "0.00" },
      ],
      estimated_annual_commission_drag: "0.00",
    });

    expect(screen.getByRole("row", { name: /Sample Fund 1/ }).textContent).toContain("₹0");
    expect(screen.queryByText(/All Direct/)).toBeNull();
  });

  it("has no plan table or All Direct claim without mutual funds", () => {
    page({});

    expect(screen.getByText("No mutual funds")).toBeTruthy();
    expect(screen.queryByText(/All Direct/)).toBeNull();
    expect(screen.queryByText("Direct vs Regular Plan Audit")).toBeNull();
  });
});

describe("OverlapRiskPage holdings without a value", () => {
  it("counts a missing price apart from a missing exchange rate", () => {
    const uncovered = (instrument_id: number, reason_code: string) =>
      ({
        instrument_id,
        name: `Sample Share ${instrument_id}`,
        kind: "equity",
        value: null,
        reason_code,
      }) as unknown as LookThroughResponse["uncovered_holdings"][number];
    const { container } = page({
      uncovered_holdings: [
        uncovered(1, "price_missing"),
        uncovered(2, "price_missing"),
        uncovered(3, "fx_rate_missing"),
      ],
    });

    expect(container.textContent).toContain("+ 2 with no price (value unknown)");
    expect(container.textContent).toContain("+ 1 with no exchange rate (value unknown)");
  });
});

describe("OverlapRiskPage X-Ray details", () => {
  it("shows the largest single company KPI card", () => {
    page({
      underlying_stocks: [
        {
          isin: "INE040A01034",
          name: "HDFC Bank Ltd",
          sector: "Financial Services",
          market_cap: "Large Cap",
          direct_value: "1000.00",
          fund_value: "2000.00",
          total_value: "3000.00",
          direct_pct: "20.0",
          fund_pct: "40.0",
          total_pct: "60.0",
          via_names: ["Sample Flexi Cap"],
          no_isin: false,
          note: null,
          country: "India",
          region: "India",
          sources: [
            {
              source_kind: "fund",
              instrument_id: 2,
              name: "Sample Flexi Cap",
              value: "2000.00",
              pct_of_company: "66.7",
            },
            {
              source_kind: "direct",
              instrument_id: 1,
              name: "HDFC Bank Ltd",
              value: "1000.00",
              pct_of_company: "33.3",
            },
          ],
        },
      ],
    });

    expect(screen.getByText("Largest Single Company")).toBeTruthy();
    expect(screen.getByText("HDFC Bank Ltd · India")).toBeTruthy();
  });

  it("expands a company row to reveal per-source values and masks them in privacy mode", () => {
    const sampleData: Partial<LookThroughResponse> = {
      underlying_stocks: [
        {
          isin: "INE040A01034",
          name: "HDFC Bank Ltd",
          sector: "Financial Services",
          market_cap: "Large Cap",
          direct_value: "1000.00",
          fund_value: "2500.00",
          total_value: "3500.00",
          direct_pct: "28.6",
          fund_pct: "71.4",
          total_pct: "100.0",
          via_names: ["Alpha Fund"],
          no_isin: false,
          note: null,
          country: "India",
          region: "India",
          sources: [
            {
              source_kind: "fund",
              instrument_id: 10,
              name: "Alpha Fund",
              value: "2500.00",
              pct_of_company: "71.4",
            },
            {
              source_kind: "direct",
              instrument_id: 1,
              name: "HDFC Bank Ltd",
              value: "1000.00",
              pct_of_company: "28.6",
            },
          ],
        },
      ],
    };

    const { rerender } = render(
      <OverlapRiskPage data={lookThrough(sampleData)} privacy={false} themeKey="light" />
    );

    const companyRow = screen.getByRole("row", { name: /HDFC Bank Ltd/ });
    fireEvent.click(companyRow);

    const breakdown = screen.getByTestId("company-source-breakdown");
    expect(breakdown.textContent).toContain("Alpha Fund");
    expect(breakdown.textContent).toContain("Direct holding");
    expect(breakdown.textContent).toContain("₹2,500.00");
    expect(breakdown.textContent).toContain("₹1,000.00");
    expect(breakdown.textContent).toContain("71.4% of exposure");

    rerender(<OverlapRiskPage data={lookThrough(sampleData)} privacy={true} themeKey="light" />);
    const maskedBreakdown = screen.getByTestId("company-source-breakdown");
    expect(maskedBreakdown.textContent).not.toMatch(/₹\d/);
    expect(maskedBreakdown.textContent).toContain("71.4% of exposure");
  });

  it("switches between funds/ETFs in FundDrilldown and masks rupee stakes in privacy mode", async () => {
    const sampleFunds: LookThroughResponse["funds"] = [
      {
        instrument_id: 10,
        name: "Alpha Equity Fund",
        isin: "INF000A01001",
        kind: "mutual_fund",
        asset_class: "equity",
        asset_class_source: "amfi",
        market_value: "10000.00",
        status: "covered",
        reason_code: null,
        reason_label: null,
        reason_detail: null,
        disclosure_month: "2026-12",
        disclosure_source: "test",
        listed_weight_pct: "100.0",
        covered_value: "10000.00",
        uncovered_value: "0.00",
        share_weight_pct: "100.0",
        not_in_shares_weight_pct: "0.0",
        not_in_shares_value: "0.00",
        trust_units_weight_pct: "0.0",
        trust_units_value: "0.00",
        stocks_count: 1,
        top_holdings: [
          {
            isin: "INE040A01034",
            name: "HDFC Bank Ltd",
            sector: "Financial Services",
            country: "India",
            weight_pct: "60.0",
            value: "6000.00",
          },
        ],
        sector_breakdown: [
          { label: "Financial Services", value: "6000.00", pct: "60.0" },
        ],
      },
      {
        instrument_id: 20,
        name: "Global Tech ETF",
        isin: "INF000A01002",
        kind: "etf",
        asset_class: "equity",
        asset_class_source: "amfi",
        market_value: "5000.00",
        status: "covered",
        reason_code: null,
        reason_label: null,
        reason_detail: null,
        disclosure_month: "2026-12",
        disclosure_source: "test",
        listed_weight_pct: "100.0",
        covered_value: "5000.00",
        uncovered_value: "0.00",
        share_weight_pct: "100.0",
        not_in_shares_weight_pct: "0.0",
        not_in_shares_value: "0.00",
        trust_units_weight_pct: "0.0",
        trust_units_value: "0.00",
        stocks_count: 1,
        top_holdings: [
          {
            isin: "US5949181045",
            name: "Microsoft Corp",
            sector: "Information Technology",
            country: "United States",
            weight_pct: "100.0",
            value: "5000.00",
          },
        ],
        sector_breakdown: [
          { label: "Information Technology", value: "5000.00", pct: "100.0" },
        ],
      },
    ];

    const { rerender } = render(
      <OverlapRiskPage
        data={lookThrough({ funds: sampleFunds })}
        privacy={false}
        themeKey="light"
      />
    );

    const drilldown = screen.getByTestId("fund-drilldown");
    expect(drilldown.textContent).toContain("HDFC Bank Ltd");
    expect(drilldown.textContent).toContain("₹6,000");

    await pickOption(
      screen.getByRole("combobox", { name: "Select fund or ETF to inspect" }),
      /Global Tech ETF/
    );

    expect(drilldown.textContent).toContain("Microsoft Corp");
    expect(drilldown.textContent).toContain("United States");
    expect(drilldown.textContent).toContain("₹5,000");

    rerender(
      <OverlapRiskPage
        data={lookThrough({ funds: sampleFunds })}
        privacy={true}
        themeKey="light"
      />
    );
    expect(screen.getByTestId("fund-drilldown").textContent).not.toMatch(/₹\d/);
  });

  it("toggles OverlapMatrix between Matrix and ranked Top pairs view", () => {
    page({
      overlap_matrix: [
        {
          scheme_a_id: 1,
          scheme_a_name: "Fund Alpha",
          scheme_b_id: 1,
          scheme_b_name: "Fund Alpha",
          overlap_pct: "100.0",
          common_stocks: 10,
        },
        {
          scheme_a_id: 1,
          scheme_a_name: "Fund Alpha",
          scheme_b_id: 2,
          scheme_b_name: "Fund Beta",
          overlap_pct: "45.0",
          common_stocks: 5,
        },
        {
          scheme_a_id: 1,
          scheme_a_name: "Fund Alpha",
          scheme_b_id: 3,
          scheme_b_name: "ETF Gamma",
          overlap_pct: "25.0",
          common_stocks: 3,
        },
        {
          scheme_a_id: 2,
          scheme_a_name: "Fund Beta",
          scheme_b_id: 3,
          scheme_b_name: "ETF Gamma",
          overlap_pct: "10.0",
          common_stocks: 1,
        },
      ],
    });

    fireEvent.click(screen.getByRole("button", { name: "Top pairs" }));
    const pairsTable = screen.getByTestId("overlap-pairs-table");
    const rows = pairsTable.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain("45.0%");
    expect(rows[1].textContent).toContain("25.0%");
    expect(rows[2].textContent).toContain("10.0%");
  });

  it("renders Region and Country charts when geography allocations are present", () => {
    page({
      region_allocation: [{ label: "India", value: "700.00", pct: "70.0" }],
      country_allocation: [
        { label: "India", value: "700.00", pct: "70.0" },
        { label: "United States", value: "300.00", pct: "30.0" },
      ],
    });

    expect(screen.getByText("Look-through Region Exposure")).toBeTruthy();
    expect(screen.getByText("Look-through Country Exposure")).toBeTruthy();
  });
});
