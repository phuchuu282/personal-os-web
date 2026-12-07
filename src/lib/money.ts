import { day } from "./data";

/** Amounts are whole đồng, null = not filled in. Months are "YYYY-MM". */
export interface Salary {
  id: "salary";
  kind: "salary";
  /** Day of the month, null = not chosen yet. */
  day: number | null;
  amount: number | null;
}
export interface Period {
  /** "period:" and the month it starts in, so that all devices mean the same one. */
  id: string;
  kind: "period";
  start: string;
  end: string;
  /** null = the usual salary */
  salary: number | null;
  spent: number | null;
}
export interface Card {
  id: string;
  kind: "card";
  name: string;
  day: number;
  /** The first month with a bill to pay. */
  from: string;
}
export interface Bill {
  /** "bill:", the card and the month. */
  id: string;
  kind: "bill";
  card: string;
  month: string;
  amount: number | null;
  paid: boolean;
}
export type Money = Salary | Period | Card | Bill;

/** Remind this many days before a card is due. */
const NOTICE = 3;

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
const before = (date: string) => day(-1, new Date(date + "T12:00"));
export const daysUntil = (date: string, today: string) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);

export const salaryOf = (money: Money[]): Salary =>
  money.find((m) => m.kind === "salary") ?? {
    id: "salary",
    kind: "salary",
    day: null,
    amount: null,
  };

export interface PeriodView extends Period {
  finished: boolean;
  left: number | null;
}
/** From the current one back to the first that was filled in, at least the last one. */
export function periods(money: Money[], today: string): PeriodView[] {
  const usual = salaryOf(money),
    payday = usual.day;
  if (!payday) return [];
  const saved = new Map(
      money.filter((m) => m.kind === "period").map((p) => [p.id, p]),
    ),
    month = today.slice(0, 7),
    current = dateIn(month, payday) <= today ? month : addMonths(month, -1),
    first = [...saved.values()]
      .filter((p) => p.spent !== null)
      .reduce(
        (min, p) => {
          const m = p.id.slice("period:".length);
          return m < min ? m : min;
        },
        addMonths(current, -1),
      ),
    result: PeriodView[] = [];
  for (let m = current; m >= first; m = addMonths(m, -1)) {
    const own = saved.get("period:" + m),
      // What was filled in keeps its dates when the payday changes later.
      dates =
        own && own.spent !== null
          ? { start: own.start, end: own.end }
          : {
              start: dateIn(m, payday),
              end: before(dateIn(addMonths(m, 1), payday)),
            },
      salary = own?.salary ?? usual.amount,
      spent = own?.spent ?? null;
    result.push({
      id: "period:" + m,
      kind: "period",
      ...dates,
      salary,
      spent,
      finished: m < current,
      left: salary === null || spent === null ? null : salary - spent,
    });
  }
  return result;
}

export interface Due {
  card: Card;
  bill: Bill;
  date: string;
}
function billOf(money: Money[], card: Card, month: string): Bill {
  const id = `bill:${card.id}:${month}`;
  return (
    money.filter((m) => m.kind === "bill").find((b) => b.id === id) ?? {
      id,
      kind: "bill",
      card: card.id,
      month,
      amount: null,
      paid: false,
    }
  );
}
/** The oldest unpaid bill of a card. */
function openBill(money: Money[], card: Card): Bill {
  let bill = billOf(money, card, card.from);
  while (bill.paid) bill = billOf(money, card, addMonths(bill.month, 1));
  return bill;
}
const dueOf = (card: Card, bill: Bill): Due => ({
  card,
  bill,
  date: dateIn(bill.month, card.day),
});

/** The next payment of every card, the most urgent first. */
export const openDues = (money: Money[]): Due[] =>
  money
    .filter((m) => m.kind === "card")
    .map((card) => dueOf(card, openBill(money, card)))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.card.name.localeCompare(b.card.name),
    );

/** The payment before the next one, to take back a wrong click. */
export function lastPaid(money: Money[], { card, bill }: Due): Bill | null {
  const last = billOf(money, card, addMonths(bill.month, -1));
  return last.paid ? last : null;
}

/** For the calendar: the next payment of every card and those of the year after it. */
export const yearOfDues = (money: Money[]): Due[] =>
  openDues(money).flatMap(({ card, bill }) =>
    Array.from({ length: 12 }, (_, n) =>
      dueOf(card, billOf(money, card, addMonths(bill.month, n))),
    ),
  );

/** The first month in which this day is not over yet. */
export function firstMonth(dayOfMonth: number, today: string): string {
  const month = today.slice(0, 7);
  return dateIn(month, dayOfMonth) >= today ? month : addMonths(month, 1);
}
export function changeCard(
  money: Money[],
  card: Card,
  changes: Pick<Card, "name" | "day">,
  today: string,
): Card {
  // A new day may still be ahead this month. But never skip a bill that is in use or late.
  const untouched =
    !money.some((m) => m.kind === "bill" && m.card === card.id) &&
    dateIn(card.from, card.day) >= today;
  return {
    ...card,
    ...changes,
    from:
      untouched && changes.day !== card.day
        ? firstMonth(changes.day, today)
        : card.from,
  };
}

export function reminders(money: Money[], today: string) {
  return {
    dues: openDues(money).filter((d) => daysUntil(d.date, today) <= NOTICE),
    /** The period that just ended, until its total is filled in. */
    period:
      periods(money, today).find((p, n) => n === 1 && p.spent === null) ?? null,
  };
}

export const dong = (n: number) => n.toLocaleString("vi-VN") + " đ";
/** Anything typed or pasted, such as "15.000.000 đ". */
export function readAmount(text: string): number | null {
  const digits = text.replace(/\D/g, "").slice(0, 12);
  return digits ? Number(digits) : null;
}
