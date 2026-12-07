import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { day, type Item } from "../lib/data";
import { saveFile } from "../lib/saveFile";
import type { Money } from "../lib/money";
import { createBackup, readMoney, readTransfer } from "../lib/transfer";
import { StorageError } from "../storage/format";
import { readData, useWorkspace, workspace } from "../store";
import { Button } from "./ui/button";

const KINDS = {
  project: "dự án",
  task: "việc",
  event: "sự kiện",
  note: "ghi chú",
  salary: "cài đặt lương",
  period: "kỳ chi tiêu",
  card: "thẻ tín dụng",
  bill: "lần đóng thẻ",
};

/** For example "2 dự án, 5 việc". */
type Entry = Item | Money;
const count = (items: Entry[]) =>
  Object.entries(KINDS)
    .map(([kind, name]) => ({
      name,
      n: items.filter((i) => i.kind === kind).length,
    }))
    .filter(({ n }) => n)
    .map(({ name, n }) => n + " " + name)
    .join(", ");

/** The data of "Việc của tôi" in this browser; it has the same address up to the folder. */
const sibling = () => localStorage.getItem("qlcv:data");

export function TransferDialog() {
  const own = useWorkspace((s) => s.items),
    ownMoney = useWorkspace((s) => s.money),
    picker = useRef<HTMLInputElement>(null),
    [found, review] = useState<{
      from: string;
      items: Item[];
      money: Money[];
    } | null>(null),
    [added, finish] = useState<Entry[] | null>(null),
    [error, warn] = useState("");

  function read(from: string, raw: string) {
    warn("");
    try {
      review({ from, items: readTransfer(raw), money: readMoney(raw) });
    } catch (e) {
      warn(
        e instanceof StorageError ? e.message : "Không đọc được dữ liệu này.",
      );
    }
  }
  const problem = error && <p role="alert">{error}</p>;

  if (added)
    return (
      <>
        <p role="status">Đã thêm {count(added)}.</p>
        {problem}
        <Button
          variant="outline"
          onClick={() => {
            const failed = workspace.commit({
              action: "undo-import",
              ids: added.map((i) => i.id),
            });
            warn(failed ?? "");
            if (failed) return;
            finish(null);
            review(null);
          }}
        >
          Hoàn tác
        </Button>
      </>
    );

  if (found) {
    const known = new Set([...own, ...ownMoney].map((i) => i.id)),
      items = found.items.filter((i) => !known.has(i.id)),
      money = found.money.filter((m) => !known.has(m.id)),
      missing = [...items, ...money];
    return (
      <>
        <p>
          <b>{found.from}</b> có{" "}
          {count([...found.items, ...found.money]) || "0 mục"}.{" "}
          {missing.length
            ? `Sẽ thêm ${count(missing)} chưa có ở đây. Mọi thứ đang có được giữ nguyên.`
            : "Không thiếu mục nào so với ở đây."}
        </p>
        {problem}
        <div className="wrap">
          <Button
            disabled={!missing.length}
            onClick={() => {
              const failed = workspace.commit({
                action: "import",
                items,
                money,
              });
              warn(failed ?? "");
              if (!failed) finish(missing);
            }}
          >
            Thêm vào đây
          </Button>
          <Button variant="outline" onClick={() => review(null)}>
            Quay lại
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      {sibling() && (
        <>
          <h3>Từ app Việc của tôi</h3>
          <p>
            Lĩnh vực, nhãn và việc con được ghi vào phần mô tả. App cũ vẫn giữ
            nguyên dữ liệu.
          </p>
          <Button
            variant="outline"
            onClick={() => read("Việc của tôi", sibling() ?? "")}
          >
            Xem trước
          </Button>
        </>
      )}
      <h3 className="mt-6">Từ Personal OS trên máy tính</h3>
      <p>
        Trong trình duyệt đang đăng nhập Personal OS, mở tab mới, gõ địa chỉ{" "}
        <code>127.0.0.1:3211/api/workspace</code>, nhấn Ctrl + S để lưu thành
        file, rồi chọn file đó ở dưới.
      </p>
      <h3 className="mt-6">File</h3>
      <p>
        Nhận file vừa lưu ở trên, bản sao lưu của app này và của Việc của tôi.
      </p>
      {problem}
      <div className="wrap">
        <Button variant="outline" onClick={() => picker.current?.click()}>
          <Upload />
          Chọn file
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            void saveFile(`personal-os-${day()}.json`, createBackup(readData()))
          }
        >
          <Download />
          Tải bản sao lưu
        </Button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          aria-label="File dữ liệu"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0];
            // So that picking the same file again counts as a change.
            e.target.value = "";
            if (file) read(file.name, await file.text());
          }}
        />
      </div>
    </>
  );
}
