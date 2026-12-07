import { useState } from "react";
import { StorageError } from "../storage/format";
import { type GitHubConnection, parseRepo } from "../storage/github";
import type { SyncState } from "../storage/sync";
import { sync, useSync } from "../store";
import { Button } from "./ui/button";

/** Shared with "Việc của tôi": the same access token covers both. */
const DATA_REPO = "viec-cua-toi-data",
  NEW_TOKEN =
    "https://github.com/settings/personal-access-tokens/new?name=Personal+OS&expires_in=365&contents=write";

const PHASE: Record<SyncState["phase"], string> = {
  idle: "Chưa đồng bộ",
  pending: "Chờ đồng bộ",
  syncing: "Đang đồng bộ…",
  synced: "Đã đồng bộ",
  retrying: "Chờ kết nối",
  stopped: "Lỗi đồng bộ",
};

export function SyncLabel() {
  return PHASE[useSync((s) => s.phase)];
}

/** On GitHub Pages the address tells who the owner is: <owner>.github.io */
function suggestedRepo(): string {
  const owner = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1];
  return owner ? `${owner}/${DATA_REPO}` : "";
}

/** "Việc của tôi" has the same address up to the folder, so its connection is readable here. */
function siblingConnection(): GitHubConnection | null {
  try {
    const found = JSON.parse(localStorage.getItem("qlcv:github") ?? "null");
    return found?.repo && found.token
      ? { repo: found.repo, token: found.token }
      : null;
  } catch {
    return null;
  }
}

function Connect() {
  const [sibling, forget] = useState(siblingConnection),
    [repoInput, setRepo] = useState(suggestedRepo),
    [token, setToken] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState("");
  async function connect(to: GitHubConnection) {
    wait(true);
    warn("");
    try {
      await sync.connect(to);
    } catch (e) {
      warn(
        e instanceof StorageError ? e.message : "Có lỗi không rõ khi kết nối.",
      );
      wait(false);
    }
  }
  const problem = error && <p role="alert">{error}</p>;

  if (sibling)
    return (
      <>
        <p>
          Máy này đã kết nối app Việc của tôi với kho riêng tư{" "}
          <b>{sibling.repo}</b>. Personal OS dùng luôn kết nối đó được, và lưu
          vào một file riêng trong kho.
        </p>
        {problem}
        <div className="wrap">
          <Button disabled={busy} onClick={() => connect(sibling)}>
            {busy ? "Đang kết nối…" : "Kết nối"}
          </Button>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              forget(null);
              warn("");
            }}
          >
            Dùng mã khác
          </Button>
        </div>
      </>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const repo = parseRepo(repoInput);
        if (repo) void connect({ repo, token: token.trim() });
        else
          warn(
            "Kho dữ liệu cần có dạng ten-cua-ban/ten-kho, hoặc dán link của kho.",
          );
      }}
    >
      <p>
        Dữ liệu được lưu vào một kho riêng tư trên GitHub của bạn, để máy tính
        và điện thoại dùng chung. Mỗi máy kết nối một lần.
      </p>
      <p>
        <a href={NEW_TOKEN} target="_blank" rel="noreferrer">
          Tạo mã truy cập
        </a>
        . Ở mục Repository access, chọn <b>Only select repositories</b> rồi chọn
        kho dữ liệu. Ở mục Permissions, Contents là <b>Read and write</b>. Chép
        mã và dán vào đây. Mã chỉ lưu trên máy này.
      </p>
      <label>
        Kho dữ liệu
        <input
          required
          value={repoInput}
          onChange={(e) => setRepo(e.target.value)}
          placeholder={"ten-cua-ban/" + DATA_REPO}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      <label>
        Mã truy cập
        <input
          required
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="github_pat_…"
        />
      </label>
      {problem}
      <Button disabled={busy}>{busy ? "Đang kết nối…" : "Kết nối"}</Button>
    </form>
  );
}

function Connected({ repo }: { repo: string }) {
  const { phase, message, lastSyncedAt } = useSync((s) => s),
    [sure, ask] = useState(false);
  if (sure)
    return (
      <>
        <p>
          Máy này sẽ quên mã truy cập và ngừng đồng bộ. Dữ liệu vẫn còn trên máy
          và trên GitHub.
        </p>
        <div className="wrap">
          <Button onClick={sync.disconnect}>Ngắt kết nối</Button>
          <Button variant="outline" onClick={() => ask(false)}>
            Quay lại
          </Button>
        </div>
      </>
    );
  return (
    <>
      <p>
        {PHASE[phase]} với kho{" "}
        <a href={"https://github.com/" + repo} target="_blank" rel="noreferrer">
          {repo}
        </a>
        .
        <br />
        {lastSyncedAt
          ? "Lần cuối: " +
            new Date(lastSyncedAt).toLocaleString("vi-VN", {
              timeStyle: "short",
              dateStyle: "short",
            })
          : "Chưa đồng bộ từ lúc mở app."}
      </p>
      {message && (
        <p role="alert">
          {message}
          {phase === "stopped" && " Các thay đổi vẫn được lưu trên máy này."}
        </p>
      )}
      <div className="wrap">
        <Button
          disabled={phase === "syncing"}
          onClick={() => void sync.syncNow()}
        >
          Đồng bộ ngay
        </Button>
        <Button variant="ghost" onClick={() => ask(true)}>
          Ngắt kết nối
        </Button>
      </div>
    </>
  );
}

export function SyncDialog() {
  const repo = useSync((s) => s.repo);
  return repo ? <Connected repo={repo} /> : <Connect />;
}
