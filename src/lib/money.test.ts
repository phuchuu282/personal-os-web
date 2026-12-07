import { describe, expect, it } from "vitest";
import {
  type Cycle,
  currentMonth,
  cycleOf,
  daysOf,
  earlierCycles,
  keyDates,
  type Money,
  readAmount,
  reminders,
  settingsOf,
} from "./money";

const days = { payday: 10, statement: 22, due: 6 };
const settings = (more: object = {}): Money => ({
  id: "settings",
  kind: "settings",
  ...days,
  ...more,
});
const cycle = (month: string, more: Partial<Cycle> = {}): Cycle => ({
  id: "cycle:" + month,
  kind: "cycle",
  salary: null,
  allowance: null,
  debt: null,
  statement: null,
  paid: null,
  ...more,
});
const december = cycle("2026-12", {
  salary: 20_000_000,
  allowance: 8_000_000,
  debt: 1_200_000,
});
const whats = (money: Money[], today: string) =>
  reminders(money, today).map((r) => r.what + " " + r.cycle.month);

describe("dates", () => {
  it("run from payday to the day before the next, with one statement inside", () => {
    expect(cycleOf([], days, "2026-12")).toMatchObject({
      start: "2026-12-10",
      end: "2027-01-09",
      next: "2027-01-10",
      statementDate: "2026-12-22",
      dueDate: "2027-01-06",
    });
    expect(currentMonth(days, "2027-01-09")).toBe("2026-12");
    expect(currentMonth(days, "2027-01-10")).toBe("2027-01");
  });

  it("find the statement also when it comes early in the month", () => {
    expect(
      cycleOf([], { payday: 25, statement: 5, due: 20 }, "2026-12"),
    ).toMatchObject({ statementDate: "2027-01-05", dueDate: "2027-01-20" });
  });

  it("leave no gap when the payday is missing in a short month", () => {
    const late = { payday: 31, statement: 10, due: 25 };
    expect(cycleOf([], late, "2027-01").end).toBe("2027-02-27");
    expect(cycleOf([], late, "2027-02").start).toBe("2027-02-28");
  });

  it("must all be chosen, with the card due before the next payday", () => {
    expect(daysOf([])).toBeNull();
    expect(daysOf([settings({ due: null })])).toBeNull();
    expect(daysOf([settings({ due: 15 })])).toBe("order");
    expect(daysOf([settings({ due: 10 })])).toBe("order");
    expect(daysOf([settings()])).toEqual(days);
  });

  it("take over what the first version of the page knew", () => {
    const old: Money[] = [
      { id: "salary", kind: "salary", day: 10 },
      { id: "x", kind: "card", day: 6 },
    ];
    expect(settingsOf(old)).toEqual(settings({ statement: null }));
    expect(settingsOf([...old, settings()])).toEqual(settings());
  });
});

describe("a cycle", () => {
  it("counts exactly what was bought with the card from payday to payday", () => {
    const open = [{ ...december, statement: 3_200_000 }];
    expect(cycleOf(open, days, "2026-12")).toMatchObject({
      kept: 12_000_000,
      before: 2_000_000,
      after: null,
      card: 2_000_000,
      rest: 6_000_000,
      closed: false,
    });
    expect(
      cycleOf(
        [...open, cycle("2027-01", { debt: 1_500_000 })],
        days,
        "2026-12",
      ),
    ).toMatchObject({
      after: 1_500_000,
      card: 3_500_000,
      rest: 4_500_000,
      closed: true,
    });
  });

  it("counts every purchase once over several cycles", () => {
    // debt on payday, then the statement, month after month
    const money = [
      cycle("2026-10", { debt: 100, statement: 350 }),
      cycle("2026-11", { debt: 80, statement: 300 }),
      cycle("2026-12", { debt: 120, statement: 200 }),
      cycle("2027-01", { debt: 60 }),
    ];
    const total = ["2026-10", "2026-11", "2026-12"]
      .map((m) => cycleOf(money, days, m).card)
      .reduce((a, b) => a + b);
    // all statements, less what was owed before, plus what is owed now
    expect(total).toBe(350 + 300 + 200 - 100 + 60);
  });

  it("knows nothing about the card without the debt on payday", () => {
    expect(
      cycleOf(
        [
          cycle("2026-12", { allowance: 8, statement: 5 }),
          cycle("2027-01", { debt: 3 }),
        ],
        days,
        "2026-12",
      ),
    ).toMatchObject({ before: null, card: 0, rest: 8, closed: false });
  });

  it("says when the card went over the allowance, and when amounts cannot be right", () => {
    const c = (more: Partial<Cycle>) =>
      cycleOf([{ ...december, ...more }], days, "2026-12");
    expect(c({ statement: 10_200_000 }).rest).toBe(-1_000_000);
    expect(c({ statement: 1_000_000 })).toMatchObject({ odd: true, card: 0 });
    expect(c({ statement: 1_200_000 })).toMatchObject({ odd: false, card: 0 });
  });

  it("lists earlier ones that were used, the newest first", () => {
    expect(
      earlierCycles(
        [
          cycle("2026-10", { salary: 1 }),
          december,
          cycle("2026-11"),
          cycle("2027-01", { debt: 0 }),
        ],
        days,
        "2027-01",
      ).map((c) => c.month),
    ).toEqual(["2026-12", "2026-10"]);
  });
});

describe("reminders", () => {
  it("follow the cycle: payday, statement, payment", () => {
    const at = (today: string, more: Partial<Cycle> = {}) =>
      whats([settings(), { ...december, ...more }], today);
    expect(whats([settings()], "2026-12-10")).toEqual(["open 2026-12"]);
    expect(at("2026-12-10")).toEqual([]);
    expect(at("2026-12-22")).toEqual(["statement 2026-12"]);
    expect(at("2026-12-22", { statement: 5 })).toEqual(["pay 2026-12"]);
    expect(at("2026-12-23", { statement: 5, paid: "2026-12-23" })).toEqual([]);
    expect(at("2026-12-23", { statement: 0 })).toEqual([]);
  });

  it("do not forget an unpaid card after the next payday", () => {
    expect(
      whats([settings(), { ...december, statement: 5 }], "2027-01-10"),
    ).toEqual(["pay 2026-12", "open 2027-01"]);
  });

  it("stay quiet without dates, and about months before the start", () => {
    expect(whats([december], "2026-12-22")).toEqual([]);
    expect(whats([settings(), december], "2026-12-12")).toEqual([]);
  });

  it("put the dates of a year into the calendar, without what is paid", () => {
    const titles = (more: Partial<Cycle>) =>
      keyDates([settings(), { ...december, ...more }], "2026-12-23")
        .filter((d) => d.date < "2027-01-10")
        .map((d) => d.date + " " + d.title);
    expect(titles({})).toEqual([
      "2026-12-10 Nhận lương",
      "2026-12-22 Sao kê thẻ tín dụng",
      "2027-01-06 Trả thẻ tín dụng",
    ]);
    expect(titles({ statement: 3_200_000 })[2]).toContain("3.200.000");
    expect(titles({ statement: 5, paid: "2026-12-23" })).toHaveLength(2);
    expect(keyDates([], "2026-12-23")).toEqual([]);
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
