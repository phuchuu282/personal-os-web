import { describe, expect, it } from "vitest";
import {
  type Bill,
  type Card,
  changeCard,
  dateIn,
  firstMonth,
  lastPaid,
  type Money,
  openDues,
  periods,
  readAmount,
  reminders,
  yearOfDues,
} from "./money";

const salary = (day: number | null, amount: number | null = 15_000_000) =>
  ({ id: "salary", kind: "salary", day, amount }) as const;
const period = (month: string, more: object = {}): Money => ({
  id: "period:" + month,
  kind: "period",
  start: month + "-07",
  end: "2027-01-06",
  salary: null,
  spent: null,
  ...more,
});
const card = (day = 15, from = "2026-12", id = "c"): Card => ({
  id,
  kind: "card",
  name: "Thẻ " + id,
  day,
  from,
});
const bill = (month: string, paid: boolean, amount: number | null): Bill => ({
  id: "bill:c:" + month,
  kind: "bill",
  card: "c",
  month,
  amount,
  paid,
});

describe("pay periods", () => {
  it("run from payday to the day before the next one", () => {
    expect(periods([salary(7)], "2027-01-06")[0]).toMatchObject({
      start: "2026-12-07",
      end: "2027-01-06",
      finished: false,
    });
    expect(periods([salary(7)], "2027-01-07").slice(0, 2)).toMatchObject([
      { start: "2027-01-07", end: "2027-02-06", finished: false },
      { start: "2026-12-07", end: "2027-01-06", finished: true },
    ]);
  });

  it("leave no gap when the payday is missing in a short month", () => {
    expect(periods([salary(31)], "2027-03-15").slice(0, 2)).toMatchObject([
      { start: "2027-02-28", end: "2027-03-30" },
      { start: "2027-01-31", end: "2027-02-27" },
    ]);
  });

  it("show what is left, also below zero, with the salary of that period", () => {
    const left = (more: object) =>
      periods([salary(7), period("2026-12", more)], "2027-01-07")[1].left;
    expect(left({ spent: 11_200_000 })).toBe(3_800_000);
    expect(left({ spent: 16_000_000 })).toBe(-1_000_000);
    expect(left({ spent: 16_000_000, salary: 20_000_000 })).toBe(4_000_000);
    expect(left({})).toBeNull();
    expect(left({ spent: 0 })).toBe(15_000_000);
  });

  it("go back to the first one filled in, with the dates it had then", () => {
    const list = periods(
      [
        salary(10),
        period("2026-09", { end: "2026-10-06", spent: 1 }),
        period("2026-11"),
      ],
      "2026-12-20",
    );
    expect(list.map((p) => p.start)).toEqual([
      "2026-12-10",
      "2026-11-10",
      "2026-10-10",
      "2026-09-07",
    ]);
    expect(list[3].end).toBe("2026-10-06");
  });

  it("need a payday", () => {
    expect(periods([], "2026-12-07")).toEqual([]);
    expect(periods([salary(null)], "2026-12-07")).toEqual([]);
  });

  it("ask for the total of the last one until it is filled in", () => {
    expect(reminders([salary(7)], "2027-01-07").period?.id).toBe(
      "period:2026-12",
    );
    expect(
      reminders([salary(7), period("2026-12", { spent: 0 })], "2027-01-07")
        .period,
    ).toBeNull();
    expect(reminders([], "2027-01-07").period).toBeNull();
  });
});

describe("credit cards", () => {
  it("start with the first day that is not over", () => {
    expect(firstMonth(7, "2026-12-07")).toBe("2026-12");
    expect(firstMonth(6, "2026-12-07")).toBe("2027-01");
    expect(dateIn("2028-02", 30)).toBe("2028-02-29");
  });

  it("go on to the next month once paid, and back when that was a mistake", () => {
    const money = [card(), bill("2026-12", true, 5)],
      [due] = openDues(money);
    expect(due).toMatchObject({
      date: "2027-01-15",
      bill: { amount: null, paid: false },
    });
    expect(lastPaid(money, due)).toEqual(money[1]);
    const [back] = openDues([card(), bill("2026-12", false, 5)]);
    expect(back).toMatchObject({ date: "2026-12-15", bill: { amount: 5 } });
    expect(lastPaid([card()], back)).toBeNull();
  });

  it("are announced three days ahead and stay while overdue", () => {
    const count = (today: string) => reminders([card()], today).dues.length;
    expect(
      ["2026-12-11", "2026-12-12", "2026-12-15", "2027-02-01"].map(count),
    ).toEqual([0, 1, 1, 1]);
  });

  it("list the most urgent one first", () => {
    expect(
      openDues([card(20), card(9, "2026-12", "b")]).map((d) => d.card.id),
    ).toEqual(["b", "c"]);
  });

  it("appear in the calendar for a year, without what is paid", () => {
    const dates = yearOfDues([card(31), bill("2026-12", true, 5)]).map(
      (d) => d.date,
    );
    expect(dates).toHaveLength(12);
    expect(dates.slice(0, 2)).toEqual(["2027-01-31", "2027-02-28"]);
  });

  it("move to a corrected day this month, but never skip a bill", () => {
    const change = (money: Money[], own: Card, day: number) =>
      changeCard(money, own, { name: "x", day }, "2026-12-07").from;
    expect(change([], card(5, "2027-01"), 25)).toBe("2026-12");
    expect(change([], card(15), 5)).toBe("2027-01");
    // overdue
    expect(change([], card(5), 6)).toBe("2026-12");
    // the amount is known already
    expect(change([bill("2026-12", false, 5)], card(15), 5)).toBe("2026-12");
  });
});

it("reads amounts however they are written", () => {
  expect(["15.000.000 đ", "0", "", "abc"].map(readAmount)).toEqual([
    15_000_000,
    0,
    null,
    null,
  ]);
});
