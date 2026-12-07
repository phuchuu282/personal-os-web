import { ChevronRight, CreditCard, FilePenLine, Wallet } from "lucide-react";
import { type Item, near, phaseOf } from "../lib/data";
import { dong, dueIn, type Reminder, shortDate } from "../lib/money";
import { Ring } from "./ring";
import { TaskRow, type TaskActions } from "./taskRow";
import { Button } from "./ui/button";

const greetings = {
  morning: "Chào buổi sáng",
  afternoon: "Chào buổi chiều",
  evening: "Chào buổi tối",
};

function MoneyRow({
  reminder: { what, cycle },
  today,
  open,
}: {
  reminder: Reminder;
  today: string;
  open: (month: string) => void;
}) {
  const [Icon, color, title, detail] = (
    {
      open: [
        Wallet,
        "#30b98f",
        "Ghi lương và khoản được tiêu",
        "Kỳ bắt đầu " + shortDate(cycle.start),
      ],
      statement: [
        FilePenLine,
        "#ff9f0a",
        "Ghi dư nợ thẻ tín dụng",
        "Sao kê " + shortDate(cycle.statementDate),
      ],
      pay: [
        CreditCard,
        "#ff453a",
        "Trả thẻ tín dụng",
        dong(cycle.record.statement ?? 0) + " · " + dueIn(cycle.dueDate, today),
      ],
    } as const
  )[what];
  return (
    <button className="item" onClick={() => open(cycle.month)}>
      <span className="badgeIcon" style={{ background: color }}>
        <Icon />
      </span>
      <span className="text">
        {title}
        <small className={what === "pay" && cycle.dueDate < today ? "red" : ""}>
          {detail}
        </small>
      </span>
      <ChevronRight />
    </button>
  );
}

export function Today({
  now,
  today,
  name,
  tasks,
  late,
  events,
  reminders,
  plan,
  start,
  project,
  color,
  selected,
  act,
  add,
  openEvent,
  openMoney,
}: {
  now: Date;
  today: string;
  name: string;
  /** Due today. */
  tasks: Item[];
  late: Item[];
  /** From today on, the next one first. */
  events: Item[];
  reminders: Reminder[];
  plan: () => void;
  /** How to begin, as long as there is nothing at all. */
  start: { transfer: () => void; connect: (() => void) | null } | null;
  project: (i: Item) => string | undefined;
  color: (i: Item) => string;
  selected?: string;
  act: TaskActions;
  add: (kind: "task" | "event") => void;
  openEvent: (i: Item) => void;
  openMoney: (month: string) => void;
}) {
  const rank = (i: Item) => (i.status === "Done" ? 2 : i.focus ? 0 : 1),
    sorted = [...tasks].sort((a, b) => rank(a) - rank(b)),
    left = sorted.filter((i) => i.status !== "Done"),
    done = tasks.length - left.length,
    schedule = events.filter((i) => i.date === today),
    first = left[0] ?? late[0];
  const rows = (list: Item[]) => (
    <div className="group">
      {list.map((i) => (
        <TaskRow
          key={i.id}
          task={i}
          project={project(i)}
          color={color(i)}
          selected={i.id === selected}
          {...{ today, act }}
        />
      ))}
    </div>
  );
  return (
    <div className="today">
      <p className="dateLine">
        {now.toLocaleDateString("vi-VN", {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </p>
      <h1>
        {greetings[phaseOf(now)]}
        {name.trim() && ", " + name.trim()}
      </h1>
      <div className="horizon">
        <i aria-hidden="true" />
        {start ? (
          <section className="glass hero start">
            <b>Bắt đầu</b>
            <p>
              Chuyển dữ liệu từ app cũ sang, rồi kết nối để máy tính và điện
              thoại dùng chung. Hoặc thêm ngay việc đầu tiên.
            </p>
            <div className="wrap">
              <Button variant="outline" onClick={start.transfer}>
                Chuyển dữ liệu cũ
              </Button>
              {start.connect && (
                <Button variant="outline" onClick={start.connect}>
                  Kết nối GitHub
                </Button>
              )}
            </div>
          </section>
        ) : (
          <button className="glass hero" onClick={plan}>
            <Ring part={done / (tasks.length || 1)} size={64} width={7}>
              {tasks.length ? done + "/" + tasks.length : 0}
            </Ring>
            <span className="text">
              <b>
                {left.length ? `Còn ${left.length} việc` : "Không còn việc nào"}
                {schedule.length > 0 && `, ${schedule.length} sự kiện`}
              </b>
              <span>
                {first
                  ? "Bắt đầu với “" + first.title + "”"
                  : "Thêm việc mới, hoặc nghỉ ngơi."}
              </span>
            </span>
          </button>
        )}
      </div>
      <div className="split">
        <div>
          <div className="section">
            <h2>Công việc</h2>
            <button onClick={() => add("task")}>Thêm</button>
          </div>
          {sorted.length ? (
            rows(sorted)
          ) : (
            <p className="group none">Chưa có việc cho hôm nay.</p>
          )}
          {late.length > 0 && (
            <>
              <div className="section">
                <h2>Quá hạn</h2>
                <span className="red">{late.length}</span>
              </div>
              {rows(late)}
            </>
          )}
        </div>
        <div>
          {reminders.length > 0 && (
            <>
              <div className="section">
                <h2>Nhắc nhở</h2>
              </div>
              <div className="group">
                {reminders.map((r) => (
                  <MoneyRow
                    key={r.what + r.cycle.month}
                    reminder={r}
                    today={today}
                    open={openMoney}
                  />
                ))}
              </div>
            </>
          )}
          <div className="section">
            <h2>Lịch trình</h2>
            <button onClick={() => add("event")}>Thêm</button>
          </div>
          {events.length ? (
            <div className="group">
              {(schedule.length ? schedule : events.slice(0, 4)).map((i) => (
                <button
                  key={i.id}
                  className="item"
                  onClick={() => openEvent(i)}
                >
                  <b className="time">{i.time}</b>
                  <span className="line" style={{ background: color(i) }} />
                  <span className="text">
                    {i.title}
                    <small>
                      {i.date !== today && near(i.date, today) + " · "}
                      {i.time} – {i.end}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="group none">Chưa có sự kiện sắp tới.</p>
          )}
        </div>
      </div>
    </div>
  );
}
