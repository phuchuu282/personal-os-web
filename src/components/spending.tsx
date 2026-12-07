import { useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";
import {
  addMonths,
  currentMonth,
  type Cycle,
  cycleOf,
  type CycleView,
  type Days,
  daysOf,
  dong,
  dueIn,
  earlierCycles,
  type Money,
  readAmount,
  type Settings,
  settingsOf,
  shortDate,
} from "../lib/money";
import { day } from "../lib/data";
import type { Change } from "../lib/workspace";
import { Button } from "./ui/button";

interface Props {
  money: Money[];
  today: string;
  commit: (change: Change) => void;
}
type Save = (record: Cycle) => void;

const grouped = (n: number | null) =>
    n === null ? "" : n.toLocaleString("vi-VN"),
  orDash = (n: number | null) => (n === null ? "–" : dong(n)),
  monthName = (month: string, today: string) =>
    +month.slice(5) +
    (month.slice(0, 4) === today.slice(0, 4) ? "" : "/" + month.slice(0, 4));

/** Saves while typing. */
function Amount({
  label,
  value,
  save,
}: {
  label: string;
  value: number | null;
  save: (n: number | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    [typed, type] = useState<string | null>(null),
    // Digits right of the cursor: the dots move, these do not.
    behind = useRef(0);
  useLayoutEffect(() => {
    if (typed === null) return;
    let at = typed.length;
    for (let n = behind.current; n > 0 && at > 0; at--)
      if (/\d/.test(typed[at - 1])) n--;
    input.current?.setSelectionRange(at, at);
  }, [typed]);
  return (
    <label className="amount">
      {label}
      <input
        ref={input}
        inputMode="numeric"
        autoComplete="off"
        placeholder="Nhập số tiền"
        value={typed ?? grouped(value)}
        onChange={(e) => {
          const { value: raw, selectionStart } = e.target,
            n = readAmount(raw);
          behind.current = raw
            .slice(selectionStart ?? raw.length)
            .replace(/\D/g, "").length;
          type(grouped(n));
          save(n);
        }}
        onBlur={() => type(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}

/** The three days that everything is counted from. */
function DaySettings({
  money,
  commit,
  done,
}: Omit<Props, "today"> & { done?: () => void }) {
  const settings = settingsOf(money);
  const choice = (k: "payday" | "statement" | "due", label: string) => (
    <label className="field">
      {label}
      <select
        value={settings[k] ?? ""}
        onChange={(e) => {
          const record: Settings = { ...settings, [k]: +e.target.value };
          commit({ action: "save-money", record });
        }}
      >
        <option value="" disabled>
          Chọn ngày
        </option>
        {Array.from({ length: 31 }, (_, n) => (
          <option key={n} value={n + 1}>
            Ngày {n + 1}
          </option>
        ))}
      </select>
      <ChevronsUpDown />
    </label>
  );
  return (
    <section className="days">
      <div className="section">
        <h2>Các ngày trong tháng</h2>
        {done && <button onClick={done}>Xong</button>}
      </div>
      <div className="group">
        {choice("payday", "Nhận lương")}
        {choice("statement", "Sao kê thẻ tín dụng")}
        {choice("due", "Hạn trả thẻ")}
      </div>
      {daysOf(money) === "order" ? (
        <p className="hint red">
          Hạn trả thẻ phải đến trước ngày lương kế tiếp thì app mới tách được
          tiền thẻ của từng kỳ. Hãy kiểm tra lại ba ngày này.
        </p>
      ) : (
        <p className="hint">
          Mỗi kỳ tính từ ngày nhận lương đến hết ngày trước kỳ lương sau.
        </p>
      )}
    </section>
  );
}

function Steps({ cycle }: { cycle: CycleView }) {
  const steps: [date: string, label: string, done: boolean][] = [
      [cycle.start, "Nhận lương", cycle.opened],
      [cycle.statementDate, "Sao kê thẻ", cycle.record.statement !== null],
      [cycle.dueDate, "Hạn trả thẻ", cycle.settled],
      [cycle.next, "Chốt kỳ", cycle.closed],
    ],
    now = steps.findIndex(([, , done]) => !done);
  return (
    <ol className="group steps">
      {steps.map(([date, label, done], n) => (
        <li key={label} className={done ? "past" : n === now ? "now" : ""}>
          <i>{done ? <Check aria-label="Đã xong" /> : n + 1}</i>
          <b>{shortDate(date)}</b>
          <small>{label}</small>
        </li>
      ))}
    </ol>
  );
}

function Summary({ cycle }: { cycle: CycleView }) {
  const { record, card, rest, kept, closed } = cycle,
    { allowance, salary, statement } = record,
    known = statement === null ? cycle.start : cycle.statementDate;
  return (
    <section className="group pad summary" aria-label="Tổng kết kỳ">
      <dl className="figures">
        <div>
          <dt>Lương nhận</dt>
          <dd>{orDash(salary)}</dd>
        </div>
        <div>
          <dt>Tổng chi trong kỳ</dt>
          <dd>{orDash(allowance)}</dd>
        </div>
        <div>
          <dt>Giữ lại ở tài khoản nguồn</dt>
          <dd className={kept !== null && kept < 0 ? "red" : "green"}>
            {orDash(kept)}
          </dd>
        </div>
      </dl>
      {allowance !== null && rest !== null && (
        <div className="rest">
          <small>
            {closed
              ? "Tiền mặt, chuyển khoản · đã chốt"
              : "Còn lại ngoài thẻ · tính đến " + shortDate(known)}
          </small>
          <strong className={rest < 0 ? "red" : ""}>{dong(rest)}</strong>
          <div className="parts" aria-hidden="true">
            {card > 0 && <i className="byCard" style={{ flexGrow: card }} />}
            {rest > 0 && <i style={{ flexGrow: rest }} />}
          </div>
          <dl className="sum">
            <div>
              <dt>Khoản được tiêu</dt>
              <dd>{dong(allowance)}</dd>
            </div>
            <div>
              <dt className="byCard">
                {closed ? "Quẹt thẻ trong kỳ" : "Đã quẹt thẻ trong kỳ"}
              </dt>
              <dd>− {dong(card)}</dd>
            </div>
          </dl>
          {rest < 0 && (
            <p className="red">
              Tiền quẹt thẻ đã vượt khoản được tiêu {dong(-rest)}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Opening({ cycle, save }: { cycle: CycleView; save: Save }) {
  const { record } = cycle;
  return (
    <section className="group pad opening" aria-label="Đầu kỳ">
      <h3>Ngày {shortDate(cycle.start)} · Đầu kỳ</h3>
      <Amount
        label="Lương nhận"
        value={record.salary}
        save={(salary) => save({ ...record, salary })}
      />
      <Amount
        label="Tách ra để tiêu"
        value={record.allowance}
        save={(allowance) => save({ ...record, allowance })}
      />
      <Amount
        label={"Dư nợ thẻ sáng " + shortDate(cycle.start)}
        value={record.debt}
        save={(debt) => save({ ...record, debt })}
      />
      {record.debt ? (
        <p className="gold">
          Là tiền quẹt của kỳ trước, không tính vào kỳ này. Để sẵn{" "}
          {dong(record.debt)} trong tài khoản tiêu: khoản này vào sao kê{" "}
          {shortDate(cycle.statementDate)}.
        </p>
      ) : (
        <p>Xem dư nợ hiện tại trong app ngân hàng. Không nợ thì ghi 0.</p>
      )}
    </section>
  );
}

function CreditCard({
  cycle,
  today,
  save,
}: {
  cycle: CycleView;
  today: string;
  save: Save;
}) {
  const { record, following, before, after } = cycle,
    { statement } = record,
    later = day(1, new Date(cycle.statementDate + "T12:00"));
  return (
    <section className="group pad" aria-label="Thẻ tín dụng">
      <h3>
        Thẻ tín dụng
        {record.paid && (
          <span className="paid">
            <Check />
            Đã trả {shortDate(record.paid)}
            <button onClick={() => save({ ...record, paid: null })}>
              Hoàn tác
            </button>
          </span>
        )}
      </h3>
      {cycle.statementDate <= today || statement !== null ? (
        <Amount
          label={"Dư nợ trên sao kê " + shortDate(cycle.statementDate)}
          value={statement}
          save={(n) => save({ ...record, statement: n })}
        />
      ) : (
        <p>
          Đến {shortDate(cycle.statementDate)} có sao kê thì ghi dư nợ vào đây.
        </p>
      )}
      {cycle.odd && (
        <p className="red">
          Sao kê nhỏ hơn dư nợ đầu kỳ. Hãy kiểm tra lại hai số này.
        </p>
      )}
      {!!statement && !record.paid && (
        <>
          <p className={cycle.dueDate < today ? "red" : "gold"}>
            Trả chậm nhất {shortDate(cycle.dueDate)} ·{" "}
            {dueIn(cycle.dueDate, today)}
          </p>
          <Button onClick={() => save({ ...record, paid: today })}>
            <Check />
            Đã trả thẻ
          </Button>
        </>
      )}
      {cycle.next <= today && (
        <Amount
          label={"Dư nợ thẻ sáng " + shortDate(cycle.next)}
          value={following.debt}
          save={(debt) => save({ ...following, debt })}
        />
      )}
      {statement !== null && (
        <dl className="sum card">
          <div>
            <dt>
              Quẹt từ {shortDate(cycle.start)} đến{" "}
              {shortDate(cycle.statementDate)}
              <small>
                {record.debt === null
                  ? "Cần dư nợ đầu kỳ"
                  : `${grouped(statement)} − ${grouped(record.debt)} đầu kỳ`}
              </small>
            </dt>
            <dd>{orDash(before)}</dd>
          </div>
          <div>
            <dt>
              Quẹt từ {shortDate(later)} đến {shortDate(cycle.end)}
              <small>Dư nợ thẻ sáng {shortDate(cycle.next)}</small>
            </dt>
            <dd>
              {after === null ? (
                <span className="muted">Chờ {shortDate(cycle.next)}</span>
              ) : (
                dong(after)
              )}
            </dd>
          </div>
          {cycle.closed && (
            <div className="total">
              <dt>Thẻ trong kỳ</dt>
              <dd className="gold">{dong(cycle.card)}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}

function Parts(props: { cycle: CycleView; today: string; save: Save }) {
  // On a phone this sets their order, which must not change while typing.
  const [opened] = useState(props.cycle.opened);
  return (
    <div className={"cycle " + (opened ? "opened" : "")}>
      <Steps {...props} />
      <Summary {...props} />
      <Opening {...props} />
      <CreditCard {...props} />
    </div>
  );
}

function CyclePage({
  money,
  today,
  commit,
  days,
  month,
  pick,
}: Props & { days: Days; month: string; pick: (month: string) => void }) {
  const current = currentMonth(days, today),
    shown = month && month < current ? month : current,
    cycle = cycleOf(money, days, shown),
    earlier = earlierCycles(money, days, current),
    save: Save = (record) => commit({ action: "save-money", record });
  return (
    <>
      <div className="cycleNav">
        <button
          className="round"
          aria-label="Kỳ trước"
          onClick={() => pick(addMonths(shown, -1))}
        >
          <ChevronLeft />
        </button>
        <span>
          <b>Kỳ tháng {monthName(shown, today)}</b>
          <small>
            Từ {shortDate(cycle.start)} đến hết {shortDate(cycle.end)}
          </small>
        </span>
        <button
          className="round"
          aria-label="Kỳ sau"
          disabled={shown === current}
          onClick={() => pick(addMonths(shown, 1))}
        >
          <ChevronRight />
        </button>
      </div>
      <Parts key={shown} {...{ cycle, today, save }} />
      {earlier.length > 0 && (
        <>
          <div className="section">
            <h2>Các kỳ trước</h2>
          </div>
          <div className="group">
            {earlier.map((c) => (
              <button
                key={c.month}
                className="item earlier"
                onClick={() => {
                  pick(c.month);
                  document.querySelector("main")?.scrollTo({ top: 0 });
                }}
              >
                <b>Tháng {monthName(c.month, today)}</b>
                <span>
                  <small>Lương</small>
                  {orDash(c.record.salary)}
                </span>
                <span>
                  <small>Tổng chi</small>
                  {orDash(c.record.allowance)}
                </span>
                <span>
                  <small>Trong đó quẹt thẻ</small>
                  {c.closed ? dong(c.card) : "–"}
                </span>
                <span className="green">
                  <small>Giữ lại</small>
                  {orDash(c.kept)}
                </span>
                <ChevronRight />
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

export function Spending({
  month,
  pick,
  ...props
}: Props & {
  /** "" = the current one */
  month: string;
  pick: (month: string) => void;
}) {
  const days = daysOf(props.money),
    ready = days !== null && days !== "order",
    [changing, change] = useState(!ready);
  return (
    <div className="spending">
      <h1>Chi tiêu</h1>
      {changing || !ready ? (
        <DaySettings
          {...props}
          done={ready ? () => change(false) : undefined}
        />
      ) : null}
      {ready && <CyclePage {...props} {...{ days, month, pick }} />}
      {ready && !changing && (
        <button className="link" onClick={() => change(true)}>
          Đổi ngày lương, ngày sao kê, hạn trả thẻ
        </button>
      )}
    </div>
  );
}
