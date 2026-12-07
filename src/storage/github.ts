import { StorageError } from "./format";

const API = import.meta.env.VITE_GITHUB_API ?? "https://api.github.com";
const FILE = "personal-os.json";

export interface GitHubConnection {
  /** "owner/name" */
  repo: string;
  token: string;
}

type Problem =
  /** No network, or GitHub is having trouble: try again later. */
  | "temporary"
  /** Someone else wrote first: read again, merge, write again. */
  | "conflict"
  /** The repository or the file is not there, or this token may not see it. */
  | "not-found"
  /** Only the user can fix this. */
  | "setup";

export class GitHubError extends StorageError {
  readonly problem: Problem;
  constructor(problem: Problem, message: string) {
    super(message);
    this.problem = problem;
  }
}

/** Accepts "owner/name" as well as a pasted link. Returns null when it is neither. */
export function parseRepo(input: string): string | null {
  const path = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "");
  const match = /^([\w-]+)\/([\w.-]+?)(\.git)?\/?$/.exec(path);
  return match ? `${match[1]}/${match[2]}` : null;
}

function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function decodeBase64(base64: string): string {
  return new TextDecoder().decode(
    Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)),
  );
}

/** One JSON file in a private repository, read and written through GitHub's REST API. */
export function openGitHub(
  { repo, token }: GitHubConnection,
  fetch = globalThis.fetch,
) {
  async function call(
    path: string,
    init: RequestInit = {},
    accept = "application/vnd.github+json",
  ) {
    let response: Response;
    try {
      response = await fetch(`${API}/repos/${repo}${path}`, {
        ...init,
        // GitHub lets browsers reuse an answer for a minute; we need the latest one.
        cache: "no-store",
        headers: {
          Accept: accept,
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
    } catch {
      throw new GitHubError(
        "temporary",
        "Không kết nối được tới GitHub. App sẽ tự thử lại.",
      );
    }
    if (response.ok) return response;

    const { status, headers } = response;
    if (status === 401) {
      throw new GitHubError(
        "setup",
        "GitHub không nhận mã truy cập này. Mã có thể bị chép thiếu, hết hạn hoặc đã bị hủy.",
      );
    }
    if (
      status === 429 ||
      (status === 403 &&
        (headers.has("retry-after") ||
          headers.get("x-ratelimit-remaining") === "0"))
    ) {
      throw new GitHubError(
        "temporary",
        "GitHub đang giới hạn số lần gọi. App sẽ tự thử lại.",
      );
    }
    if (status === 403) {
      throw new GitHubError(
        "setup",
        `Mã truy cập không có quyền ghi vào ${repo}. Mã cần quyền Contents: Read and write.`,
      );
    }
    if (status === 404) {
      throw new GitHubError(
        "not-found",
        `Không thấy kho ${repo}, hoặc mã truy cập chưa được cấp quyền vào kho này.`,
      );
    }
    // 409: the file changed since we read it. 422: it was created since we looked.
    if (status === 409 || status === 422) {
      throw new GitHubError(
        "conflict",
        "Dữ liệu trên GitHub thay đổi liên tục. Hãy thử lại.",
      );
    }
    throw new GitHubError(
      "temporary",
      `GitHub đang gặp sự cố (${status}). App sẽ tự thử lại.`,
    );
  }

  return {
    /** Refuses public repositories: everyone could read the data there. */
    async check(): Promise<void> {
      const info = await (await call("")).json();
      if (info.private !== true) {
        throw new GitHubError(
          "setup",
          `Kho ${repo} đang công khai nên ai cũng đọc được. Hãy dùng một kho riêng tư (Private).`,
        );
      }
    },

    /** null when the file does not exist yet. */
    async read(): Promise<{ raw: string; sha: string } | null> {
      let response: Response;
      try {
        response = await call(`/contents/${FILE}`);
      } catch (error) {
        // Also the answer when the repository is out of reach; write() then reports it.
        if (error instanceof GitHubError && error.problem === "not-found")
          return null;
        throw error;
      }
      const { sha, encoding, content } = await response.json();
      if (encoding === "base64") return { raw: decodeBase64(content), sha };
      // Above 1 MB GitHub leaves the content out; fetch it separately.
      const blob = await call(
        `/git/blobs/${sha}`,
        {},
        "application/vnd.github.raw+json",
      );
      return { raw: await blob.text(), sha };
    },

    /** `sha` is the version this replaces; null creates the file. */
    async write(raw: string, sha: string | null): Promise<void> {
      await call(`/contents/${FILE}`, {
        method: "PUT",
        body: JSON.stringify({
          message: "Đồng bộ Personal OS",
          content: encodeBase64(raw),
          ...(sha && { sha }),
        }),
      });
    },
  };
}
