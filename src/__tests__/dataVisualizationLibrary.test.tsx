import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import VisualizationChart from "../components/charts/VisualizationChart";
import { THEMES, niceTicks, pieSlices, toCSV, valueDomain, linearScale, type Series } from "../lib/chartUtils";

const CATEGORIES = ["Jan", "Feb", "Mar"];
const SERIES: Series[] = [
  { id: "paid", name: "Paid", values: [100, 250, 175] },
  { id: "owed", name: "Owed", values: [50, 20, 80] },
];

const svg = () => screen.getByRole("img") as unknown as SVGSVGElement;
const symbols = () => Array.from(svg().querySelectorAll("[role='graphics-symbol']"));

describe("Data visualization library", () => {
  it("computes round axis ticks, honest bar domains and linear scales", () => {
    expect(niceTicks(0, 97)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(-12, 37, 5)).toEqual([-20, -10, 0, 10, 20, 30, 40]);
    expect(niceTicks(5, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(valueDomain(SERIES, true)).toEqual([0, 250]);
    expect(valueDomain(SERIES, true, true)).toEqual([0, 300]); // stacked totals: 150, 270, 255
    expect(valueDomain([{ id: "a", name: "a", values: [80, 90] }], false)).toEqual([80, 90]); // line charts need not start at zero
    expect(linearScale(0, 100, 200, 0)(25)).toBe(150);
  });

  it("renders every chart type with the right marks", () => {
    const counts: Record<string, number> = {};
    for (const type of ["bar", "stackedBar", "line", "area", "scatter", "pie", "donut"] as const) {
      const { unmount } = render(<VisualizationChart type={type} title={`${type} chart`} categories={CATEGORIES} series={SERIES} exportFormats={[]} />);
      expect(svg()).toHaveAttribute("data-chart-type", type);
      counts[type] = symbols().length;
      if (type === "area") expect(svg().querySelectorAll("path[fill-opacity]")).toHaveLength(2);
      if (type === "line") expect(svg().querySelectorAll("path[fill='none']")).toHaveLength(2);
      unmount();
    }
    // 2 series × 3 categories for cartesian charts; pies show the first series' 3 slices.
    expect(counts).toEqual({ bar: 6, stackedBar: 6, line: 6, area: 6, scatter: 6, pie: 3, donut: 3 });
  });

  it("sizes pie slices by share and leaves out empty values", () => {
    const slices = pieSlices(["A", "B", "C", "D"], [50, 30, 0, 20]);
    expect(slices.map((s) => [s.label, Math.round(s.percent)])).toEqual([["A", 50], ["B", 30], ["D", 20]]);
    expect(slices[slices.length - 1].endAngle).toBeCloseTo(Math.PI * 2);

    render(<VisualizationChart type="pie" title="Split" categories={["A", "B", "C", "D"]} series={[{ id: "s", name: "Share", values: [50, 30, 0, 20] }]} />);
    expect(symbols().map((p) => p.getAttribute("data-percent"))).toEqual(["50.0", "30.0", "20.0"]);
  });

  it("shows a tooltip on hover and on keyboard focus, and reports clicks", () => {
    const onPointClick = jest.fn();
    render(<VisualizationChart type="bar" title="Payments" categories={CATEGORIES} series={SERIES} formatValue={(v) => `$${v}`} onPointClick={onPointClick} />);
    const febPaid = screen.getByRole("graphics-symbol", { name: "Paid, Feb: $250" });

    fireEvent.mouseEnter(febPaid);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Paid · Feb: $250");
    fireEvent.mouseLeave(febPaid);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    const marchOwed = screen.getByRole("graphics-symbol", { name: "Owed, Mar: $80" });
    expect(marchOwed).toHaveAttribute("tabindex", "0");
    fireEvent.focus(marchOwed);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Owed · Mar: $80");

    fireEvent.click(febPaid);
    fireEvent.keyDown(marchOwed, { key: "Enter" });
    expect(onPointClick.mock.calls.map(([p]) => [p.seriesId, p.category, p.value])).toEqual([
      ["paid", "Feb", 250],
      ["owed", "Mar", 80],
    ]);
  });

  it("toggles series from the legend and rescales the axis", () => {
    render(<VisualizationChart type="bar" title="Payments" categories={CATEGORIES} series={SERIES} />);
    const paid = within(screen.getByRole("list", { name: "Legend" })).getByRole("button", { name: "Paid" });
    expect(paid).toHaveAttribute("aria-pressed", "true");
    const axisMax = () => Math.max(...Array.from(svg().querySelectorAll("g[aria-hidden] text")).map((t) => Number(t.textContent?.replace(/,/g, ""))).filter(Number.isFinite));
    expect(axisMax()).toBe(250);

    fireEvent.click(paid);
    expect(paid).toHaveAttribute("aria-pressed", "false");
    expect(symbols()).toHaveLength(3);
    expect(axisMax()).toBe(80);

    fireEvent.click(within(screen.getByRole("list", { name: "Legend" })).getByRole("button", { name: "Owed" }));
    expect(screen.getByRole("status")).toHaveTextContent("No data to display");
  });

  it("applies themes, palettes, size, formatters and accessible titles", () => {
    render(
      <VisualizationChart
        type="line"
        title="Monthly volume"
        description="Paid and owed amounts per month"
        categories={CATEGORIES}
        series={[{ ...SERIES[0], color: "#ff0000" }, SERIES[1]]}
        palette={["#123456", "#abcdef"]}
        theme="dark"
        width={600}
        height={300}
        showGrid={false}
        formatValue={(v) => `${v} XLM`}
      />,
    );
    const chart = screen.getByRole("img", { name: "Monthly volume" });
    expect(chart).toHaveAccessibleDescription("Paid and owed amounts per month");
    expect(chart).toHaveAttribute("viewBox", "0 0 600 300");
    expect(chart.getAttribute("style")).toContain(`background: ${THEMES.dark.background}`.replace("#030712", "rgb(3, 7, 18)"));
    expect(chart.querySelector("[data-series='paid'] path")).toHaveAttribute("stroke", "#ff0000"); // explicit colour wins
    expect(chart.querySelector("[data-series='owed'] path")).toHaveAttribute("stroke", "#abcdef"); // palette by position
    expect(chart.querySelectorAll("[data-grid]")).toHaveLength(0);
    expect(screen.getByRole("graphics-symbol", { name: "Paid, Jan: 100 XLM" })).toBeInTheDocument();
  });

  it("exports data as CSV and the chart as SVG", () => {
    expect(toCSV(["Q1, early", 'He said "hi"'], [{ id: "a", name: "Amount", values: [1, 2] }])).toBe(
      'Category,Amount\r\n"Q1, early",1\r\n"He said ""hi""",2',
    );

    const blobs: Blob[] = [];
    const names: string[] = [];
    URL.createObjectURL = jest.fn((b: Blob) => (blobs.push(b), "blob:x"));
    URL.revokeObjectURL = jest.fn();
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });

    render(<VisualizationChart type="bar" title="Q1 Payments" categories={CATEGORIES} series={SERIES} exportFormats={["csv", "svg"]} />);
    expect(screen.queryByRole("button", { name: "Export PNG" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    fireEvent.click(screen.getByRole("button", { name: "Export SVG" }));

    expect(names).toEqual(["q1-payments.csv", "q1-payments.svg"]);
    expect(blobs[0].type).toBe("text/csv;charset=utf-8");
    expect(blobs[1].type).toBe("image/svg+xml");
    click.mockRestore();
  });

  it("serialises a standalone SVG document and handles empty data", async () => {
    const { serializeSVG } = await import("../lib/chartUtils");
    render(<VisualizationChart type="scatter" title="Points" categories={CATEGORIES} series={SERIES} theme="dark" />);
    const text = serializeSVG(svg(), THEMES.dark.background);
    expect(text.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(text).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(text).toContain("background:#030712");
    expect((text.match(/<circle/g) ?? []).length).toBe(6);

    render(<VisualizationChart type="bar" title="Nothing" categories={[]} series={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent("No data to display");
    expect(screen.queryAllByRole("button", { name: /Export/ })).toHaveLength(3); // only the first chart's buttons
  });
});
