import { day } from "./data";

/** Amounts are whole đồng, null = not filled in. Months are "YYYY-MM". */
export interface Settings {
  id: "settings";
  kind: "settings";
  /** Days of the month, null = not chosen yet. */
  payday: number | null;
  statement: number | null;
  due: number | null;
}
/** From one payday to the day before the next. */
export interface Cycle {
  /** "cycle:" and the month it starts in, so that all devices mean the same one. */
  id: string;
  kind: "cycle";
  salary: number | null;
  /** Set apart for spending. The card is paid from it too. */
  allowance: number | null;
  /** What the card owed on the morning of the payday. */
  debt: number | null;
  /** What the card owed on the statement. */
  statement: number | null;
  /** The day the statement was paid. */
  paid: string | null;
}
/** The first version of the page wrote these. They stay in the data, unused but for their days. */
export interface Old {
  id: string;
  kind: "salary" | "period" | "card" | "bill";
  day?: number | null;
}
export type Money = Settings | Cycle | Old;

export interface Days {
  payday: number;
  statement: number;
  due: number;
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return day(0, new Date(y, m - 1 + n, 1)).slice(0, 7);
}
/** Short months end early: the 31st is the 28th in February. */
export function dateIn(month: string, dayOfMonth: number): string {
  const [y, m] = month.split("-").map(Number),
    last = new Date(y, m, 0).getDate();
  return month + "-" + String(Math.min(dayOfMonth, last)).padStart(2, "0");
}
export const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

export function settingsOf(money: Money[]): Settings {
  const old = (kind: Old["kind"]) =>
    money.find((m): m is Old => m.kind === kind)?.day ?? null;
  return (
    money.find((m) => m.kind === "settings") ?? {
      id: "settings",
      kind: "settings",
      payday: old("salary"),
      statement: null,
      due: old("card"),
    }
  );
}

function datesOf(month: string, days: Days) {
  const start = dateIn(month, days.payday),
    next = dateIn(addMonths(month, 1), days.payday),
    first = dateIn(month, days.statement),
    statement =
      first >= start ? first : dateIn(addMonths(month, 1), days.statement),
    closing = statement.slice(0, 7),
    soon = dateIn(closing, days.due);
  return {
    start,
    /** The last day. */
    end: day(-1, new Date(next + "T12:00")),
    next,
    statementDate: statement,
    dueDate: soon > statement ? soon : dateIn(addMonths(closing, 1), days.due),
  };
}

/**
 * null until all are chosen, "order" when the card is due only after the next payday:
 * then what it owes that morning would still contain the statement.
 */
export function daysOf(money: Money[]): Days | "order" | null {
  const { payday, statement, due } = settingsOf(money);
  if (!payday || !statement || !due) return null;
  const days = { payday, statement, due },
    dates = datesOf("2027-07", days);
  return dates.dueDate < dates.next ? days : "order";
}

export function currentMonth(days: Days, today: string): string {
  const month = today.slice(0, 7);
  return dateIn(month, days.payday) <= today ? month : addMonths(month, -1);
}

function recordOf(money: Money[], month: string): Cycle {
  const id = "cycle:" + month;
  return (
    money.find((m): m is Cycle => m.kind === "cycle" && m.id === id) ?? {
      id,
      kind: "cycle",
      salary: null,
      allowance: null,
      debt: null,
      statement: null,
      paid: null,
    }
  );
}
const used = (c: Cycle) =>
  [c.salary, c.allowance, c.debt, c.statement].some((n) => n !== null);

export type CycleView = ReturnType<typeof cycleOf>;
export function cycleOf(money: Money[], days: Days, month: string) {
  const record = recordOf(money, month),
    following = recordOf(money, addMonths(month, 1)),
    { salary, allowance, debt, statement } = record,
    // The statement also holds what was bought before this payday.
    before =
      debt === null || statement === null
        ? null
        : Math.max(0, statement - debt),
    // By the next payday the statement is paid, so only newer purchases are left.
    after = following.debt,
    closed = before !== null && after !== null,
    /** Bought with the card in this cycle, as far as known. */
    card = (before ?? 0) + (before === null ? 0 : (after ?? 0));
  return {
    month,
    record,
    following,
    ...datesOf(month, days),
    before,
    after,
    card,
    closed,
    /** The two amounts cannot both be right. */
    odd: debt !== null && statement !== null && statement < debt,
    kept: salary === null || allowance === null ? null : salary - allowance,
    /** What the card leaves of the allowance. */
    rest: allowance === null ? null : allowance - card,
    opened: salary !== null && allowance !== null && debt !== null,
    settled: record.paid !== null || statement === 0,
  };
}

/** The cycles before this month that something was filled in for, the newest first. */
export const earlierCycles = (money: Money[], days: Days, month: string) =>
  money
    .filter((m) => m.kind === "cycle")
    .filter(used)
    .map((c) => c.id.slice("cycle:".length))
    .filter((m) => m < month)
    .sort()
    .reverse()
    .map((m) => cycleOf(money, days, m));

export interface Reminder {
  what: "open" | "statement" | "pay";
  cycle: CycleView;
}
export function reminders(money: Money[], today: string): Reminder[] {
  const days = daysOf(money);
  if (!days || days === "order") return [];
  const month = currentMonth(days, today),
    last = cycleOf(money, days, addMonths(month, -1)),
    cycle = cycleOf(money, days, month),
    result: Reminder[] = [];
  for (const c of used(last.record) ? [last, cycle] : [cycle]) {
    if (c === cycle && !c.opened) result.push({ what: "open", cycle: c });
    if (c.record.statement === null) {
      if (c.statementDate <= today)
        result.push({ what: "statement", cycle: c });
    } else if (!c.settled) result.push({ what: "pay", cycle: c });
  }
  return result;
}

/** For the calendar: the current cycle and the year after it, without what is paid. */
export function keyDates(money: Money[], today: string) {
  const days = daysOf(money);
  if (!days || days === "order") return [];
  const month = currentMonth(days, today);
  return Array.from({ length: 13 }, (_, n) => {
    const c = cycleOf(money, days, addMonths(month, n)),
      { statement } = c.record;
    return [
      { id: c.record.id + ":pay", title: "Nhận lương", date: c.start },
      {
        id: c.record.id + ":statement",
        title: "Sao kê thẻ tín dụng",
        date: c.statementDate,
      },
      ...(c.settled
        ? []
        : [
            {
              id: c.record.id + ":due",
              title:
                "Trả thẻ tín dụng" +
                (statement === null ? "" : " · " + dong(statement)),
              date: c.dueDate,
            },
          ]),
    ];
  }).flat();
}

/** "2026-12-08" as "8/12" */
export const shortDate = (date: string) =>
  +date.slice(8) + "/" + +date.slice(5, 7);
export function dueIn(date: string, today: string) {
  const n = daysUntil(date, today);
  return n < 0
    ? `quá hạn ${-n} ngày`
    : n === 0
      ? "hạn hôm nay"
      : `còn ${n} ngày`;
}
export const dong = (n: number) => n.toLocaleString("vi-VN") + " đ";
/** Anything typed or pasted, such as "15.000.000 đ". */
export function readAmount(text: string): number | null {
  const digits = text.replace(/\D/g, "").slice(0, 12);
  return digits ? Number(digits) : null;
}
