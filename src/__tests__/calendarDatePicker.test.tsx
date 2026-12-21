import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import CalendarDatePicker, { dateKey } from "../components/CalendarDatePicker";

const MARCH_2026 = new Date(2026, 2, 1);
const day = (iso: string) => screen.getByRole("button", { name: iso });

describe("CalendarDatePicker", () => {
  it("selects a single date and reports it", () => {
    const onChange = jest.fn();
    render(<CalendarDatePicker initialMonth={MARCH_2026} onChange={onChange} />);

    fireEvent.click(day("2026-03-15"));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(dateKey(onChange.mock.calls[0][0])).toBe("2026-03-15");
    expect(day("2026-03-15")).toHaveAttribute("aria-pressed", "true");
    // Choosing another date replaces the first.
    fireEvent.click(day("2026-03-20"));
    expect(day("2026-03-15")).toHaveAttribute("aria-pressed", "false");
    expect(day("2026-03-20")).toHaveAttribute("aria-pressed", "true");
  });

  it("selects a range and marks the days between its ends", () => {
    const onChange = jest.fn();
    render(<CalendarDatePicker mode="range" initialMonth={MARCH_2026} onChange={onChange} />);

    fireEvent.click(day("2026-03-10"));
    fireEvent.click(day("2026-03-13"));

    const last = onChange.mock.calls.at(-1)[0];
    expect([dateKey(last.start), dateKey(last.end)]).toEqual(["2026-03-10", "2026-03-13"]);
    expect(day("2026-03-11")).toHaveAttribute("data-in-range", "true");
    expect(day("2026-03-12")).toHaveAttribute("data-in-range", "true");
    expect(day("2026-03-14")).not.toHaveAttribute("data-in-range");
    expect(day("2026-03-10")).toHaveAttribute("aria-pressed", "true");
    expect(day("2026-03-13")).toHaveAttribute("aria-pressed", "true");
  });

  it("orders a range picked end-first, and a third click starts a new range", () => {
    const onChange = jest.fn();
    render(<CalendarDatePicker mode="range" initialMonth={MARCH_2026} onChange={onChange} />);

    fireEvent.click(day("2026-03-20"));
    fireEvent.click(day("2026-03-05"));
    let last = onChange.mock.calls.at(-1)[0];
    expect([dateKey(last.start), dateKey(last.end)]).toEqual(["2026-03-05", "2026-03-20"]);

    fireEvent.click(day("2026-03-25"));
    last = onChange.mock.calls.at(-1)[0];
    expect(dateKey(last.start)).toBe("2026-03-25");
    expect(last.end).toBeNull();
  });

  it("toggles multiple dates and respects maxSelections", () => {
    const onChange = jest.fn();
    render(<CalendarDatePicker mode="multiple" maxSelections={2} initialMonth={MARCH_2026} onChange={onChange} />);

    fireEvent.click(day("2026-03-09"));
    fireEvent.click(day("2026-03-02"));
    expect(onChange.mock.calls.at(-1)[0].map(dateKey)).toEqual(["2026-03-02", "2026-03-09"]);

    // At the limit: a third date is refused.
    fireEvent.click(day("2026-03-30"));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(day("2026-03-30")).toHaveAttribute("aria-pressed", "false");

    // Clicking a selected date removes it.
    fireEvent.click(day("2026-03-09"));
    expect(onChange.mock.calls.at(-1)[0].map(dateKey)).toEqual(["2026-03-02"]);
  });

  it("does not select days outside min/max or rejected by isDateDisabled", () => {
    const onChange = jest.fn();
    render(
      <CalendarDatePicker
        initialMonth={MARCH_2026}
        minDate={new Date(2026, 2, 5)}
        maxDate={new Date(2026, 2, 25)}
        isDateDisabled={(d) => d.getDay() === 0}
        onChange={onChange}
      />,
    );

    expect(day("2026-03-04")).toBeDisabled();
    expect(day("2026-03-26")).toBeDisabled();
    expect(day("2026-03-08")).toBeDisabled(); // a Sunday
    fireEvent.click(day("2026-03-04"));
    expect(onChange).not.toHaveBeenCalled();
    expect(day("2026-03-05")).toBeEnabled();
  });

  it("navigates months and supports a Monday week start and a custom locale", () => {
    render(<CalendarDatePicker initialMonth={MARCH_2026} weekStartsOn={1} locale="en-GB" />);

    expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Mon");
    expect(screen.getByRole("grid", { name: "March 2026" })).toBeInTheDocument();
    // 1 March 2026 is a Sunday: with Monday first it is the 7th cell of row one.
    const firstRowCells = screen.getAllByRole("row")[1].querySelectorAll("td");
    expect(firstRowCells[6]).toHaveTextContent("1");

    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByRole("grid", { name: "April 2026" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
    expect(screen.getByRole("grid", { name: "February 2026" })).toBeInTheDocument();
  });
});
