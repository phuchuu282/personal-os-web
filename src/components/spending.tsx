import { useLayoutEffect, useRef, useState } from "react";
import { Check, CreditCard, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { fmt } from "../lib/data";
import {
  type Card,
  changeCard,
  daysUntil,
  dong,
  type Due,
  firstMonth,
  lastPaid,
  type Money,
  openDues,
  type Period,
  periods,
  type PeriodView,
  readAmount,
  reminders,
  salaryOf,
} from "../lib/money";
import type { Change } from "../lib/workspace";
import { Button } from "./ui/button";

interface Props {
  money: Money[];
  today: string;
  commit: (change: Change) => void;
}

const grouped = (n: number | null) =>
    n === null ? "" : n.toLocaleString("vi-VN"),
  short = (date: string) => +date.slice(8) + "/" + +date.slice(5, 7),
  range = (p: Period) =>
    `${short(p.start)} – ${short(p.end)}/${p.end.slice(0, 4)}`,
  monthName = (month: string) =>
    "tháng " + +month.slice(5) + "/" + month.slice(0, 4);

function when(date: string, today: string) {
  const n = daysUntil(date, today);
  return n < 0
    ? `quá hạn ${-n} ngày`
    : n === 0
      ? "hạn hôm nay"
      : `còn ${n} ngày`;
}

/** Saves while typing. An emptied field stays empty until it is left. */
function Amount({
  label,
  value,
  save,
  placeholder = "Nhập số tiền",
}: {
  label: string;
  value: number | null;
  save: (n: number | null) => void;
  placeholder?: string;
}) {
  const input = useRef<HTMLInputElement>(null),
    [typed, type] = useState<string | null>(null),
    // Digits right of the cursor: the dots move, these do not.
    behind = useRef(0),
    text = typed ?? grouped(value);
  useLayoutEffect(() => {
    if (typed === null) return;
    let at = typed.length;
    for (let n = behind.current; n > 0 && at > 0; at--)
      if (/\d/.test(typed[at - 1])) n--;
    input.current?.setSelectionRange(at, at);
  }, [typed]);
  return (
    <label>
      {label}
      <input
        ref={input}
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        value={text}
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

function DaySelect({
  label,
  value,
  change,
}: {
  label: string;
  value: number | null;
  change: (day: number) => void;
}) {
  return (
    <label>
      {label}
      <select
        required
        value={value ?? ""}
        onChange={(e) => change(+e.target.value)}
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
    </label>
  );
}

function CardForm({
  card,
  save,
  cancel,
  remove,
}: {
  card?: Card;
  save: (changes: Pick<Card, "name" | "day">) => void;
  cancel: () => void;
  remove?: () => void;
}) {
  const [name, rename] = useState(card?.name ?? ""),
    [day, pick] = useState(card?.day ?? null),
    [sure, confirm] = useState(false);
  return (
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && day) save({ name: name.trim(), day });
      }}
    >
      <label>
        Tên thẻ
        <input
          autoFocus
          required
          maxLength={40}
          placeholder="Ví dụ: Thẻ VIB"
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <DaySelect label="Hạn đóng tiền hằng tháng" value={day} change={pick} />
      {sure ? (
        <>
          <p>Xóa thẻ này cùng các số tiền đã nhập cho thẻ?</p>
          <div className="wrap">
            <Button type="button" onClick={remove}>
              Xóa thẻ
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => confirm(false)}
            >
              Giữ lại
            </Button>
          </div>
        </>
      ) : (
        <div className="wrap">
          <Button disabled={!name.trim() || !day}>
            {card ? "Lưu" : "Thêm thẻ"}
          </Button>
          <Button type="button" variant="outline" onClick={cancel}>
            Hủy
          </Button>
          {remove && (
            <Button
              type="button"
              variant="ghost"
              className="red"
              onClick={() => confirm(true)}
            >
              <Trash2 />
              Xóa
            </Button>
          )}
        </div>
      )}
    </form>
  );
}

function CardTile({
  due,
  money,
  today,
  commit,
  edit,
}: Props & { due: Due; edit: () => void }) {
  const { card, bill, date } = due,
    last = lastPaid(money, due),
    late = date < today;
  return (
    <section className="card" aria-label={card.name}>
      <div className="bar">
        <h3>{card.name}</h3>
        <Button
          size="icon"
          variant="ghost"
          aria-label={"Sửa " + card.name}
          title="Sửa thẻ"
          onClick={edit}
        >
          <Pencil />
        </Button>
      </div>
      <p className={late ? "red" : ""}>
        Hạn {short(date)}/{date.slice(0, 4)} · {when(date, today)}
      </p>
      <Amount
        key={bill.id}
        label="Số phải đóng"
        placeholder="Nhập theo sao kê"
        value={bill.amount}
        save={(amount) =>
          commit({ action: "save-money", record: { ...bill, amount } })
        }
      />
      <Button
        variant="outline"
        onClick={() =>
          commit({ action: "save-money", record: { ...bill, paid: true } })
        }
      >
        <Check />
        Đã đóng
      </Button>
      {last && (
        <small>
          Đã đóng {monthName(last.month)}
          {last.amount !== null && ": " + dong(last.amount)}{" "}
          <button
            className="undo"
            onClick={() =>
              commit({ action: "save-money", record: { ...last, paid: false } })
            }
          >
            Hoàn tác
          </button>
        </small>
      )}
    </section>
  );
}

function PeriodRow({
  period,
  commit,
}: {
  period: PeriodView;
  commit: Props["commit"];
}) {
  const { finished, left, ...record } = period,
    name = range(period),
    save = (changes: Partial<Period>) =>
      commit({ action: "save-money", record: { ...record, ...changes } });
  return (
    <section className="card period" aria-label={"Kỳ " + name}>
      <div>
        <strong>{name}</strong>
        <small>{finished ? "Đã kết thúc" : "Kỳ này"}</small>
      </div>
      <Amount
        label="Lương"
        value={period.salary}
        save={(salary) => save({ salary })}
      />
      {finished || period.spent !== null ? (
        <Amount
          label="Đã tiêu"
          value={period.spent}
          save={(spent) => save({ spent })}
        />
      ) : (
        <div>
          Đã tiêu
          <p>Ghi khi hết kỳ</p>
        </div>
      )}
      <div>
        Còn lại
        <p className={"left " + (left !== null && left < 0 ? "red" : "")}>
          {left === null ? "–" : dong(left)}
        </p>
      </div>
    </section>
  );
}

export function Spending({ money, today, commit }: Props) {
  // The id of the card that is being edited, or "new".
  const [editing, edit] = useState(""),
    salary = salaryOf(money),
    dues = openDues(money),
    total = dues.reduce((sum, d) => sum + (d.bill.amount ?? 0), 0),
    unknown = dues.filter((d) => d.bill.amount === null).length,
    list = periods(money, today);
  return (
    <div className="spending">
      <div className="bar">
        <h1>Chi tiêu</h1>
      </div>
      <div className="bar">
        <h2>
          <CreditCard />
          Thẻ tín dụng
        </h2>
        {!!dues.length && (
          <span>
            Phải đóng <strong>{dong(total)}</strong>
            {!!unknown && <small>{unknown} thẻ chưa nhập số tiền</small>}
          </span>
        )}
      </div>
      <div className="cards">
        {dues.map((due) =>
          editing === due.card.id ? (
            <CardForm
              key={due.card.id}
              card={due.card}
              cancel={() => edit("")}
              save={(changes) => {
                commit({
                  action: "save-money",
                  record: changeCard(money, due.card, changes, today),
                });
                edit("");
              }}
              remove={() => {
                commit({ action: "delete-card", id: due.card.id });
                edit("");
              }}
            />
          ) : (
            <CardTile
              key={due.card.id}
              {...{ due, money, today, commit }}
              edit={() => edit(due.card.id)}
            />
          ),
        )}
        {editing === "new" && (
          <CardForm
            cancel={() => edit("")}
            save={(changes) => {
              commit({
                action: "save-money",
                record: {
                  id: crypto.randomUUID(),
                  kind: "card",
                  ...changes,
                  from: firstMonth(changes.day, today),
                },
              });
              edit("");
            }}
          />
        )}
      </div>
      {editing !== "new" && (
        <button className="add" onClick={() => edit("new")}>
          <Plus />
          Thêm thẻ
        </button>
      )}

      <div className="bar">
        <h2>
          <Wallet />
          Lương
        </h2>
      </div>
      <section className="card salary">
        <DaySelect
          label="Ngày nhận lương"
          value={salary.day}
          change={(day) =>
            commit({ action: "save-money", record: { ...salary, day } })
          }
        />
        <Amount
          label="Lương mỗi tháng"
          value={salary.amount}
          save={(amount) =>
            commit({ action: "save-money", record: { ...salary, amount } })
          }
        />
      </section>

      <div className="bar">
        <h2>Tổng kết từng kỳ</h2>
      </div>
      <p>
        {list.length
          ? "Hết kỳ, nhập tổng số đã tiêu, gồm cả tiền quẹt thẻ. Tháng nào lương khác thì sửa ở kỳ đó."
          : "Chọn ngày nhận lương để app chia kỳ."}
      </p>
      {list.map((p) => (
        <PeriodRow key={p.id} period={p} commit={commit} />
      ))}
    </div>
  );
}

/** What needs attention now, for the start page. */
export function MoneyReminders({
  money,
  today,
  open,
}: Omit<Props, "commit"> & { open: () => void }) {
  const { dues, period } = reminders(money, today);
  if (!dues.length && !period) return null;
  return (
    <>
      <div className="bar">
        <h2>
          <Wallet />
          Nhắc chi tiêu
        </h2>
      </div>
      <div className="priorities">
        {dues.map(({ card, bill, date }) => (
          <div className="task" key={card.id}>
            <CreditCard className={date < today ? "red" : "gold"} />
            <button className="title" onClick={open}>
              Đóng {card.name}
              {bill.amount !== null && " · " + dong(bill.amount)}
            </button>
            <small className={date < today ? "red" : ""}>
              {fmt(date)} · {when(date, today)}
            </small>
          </div>
        ))}
        {period && (
          <div className="task">
            <Wallet className="purple" />
            <button className="title" onClick={open}>
              Ghi tổng đã tiêu kỳ {range(period)}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
