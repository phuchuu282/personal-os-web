/** Test stand-in: the few GitHub endpoints that github.ts uses, for one repository. */
export function createFakeGitHub({
  repo = "toi/du-lieu",
  token = "good-token",
} = {}) {
  const github = {
    isPrivate: true,
    readOnly: false,
    offline: false,
    /** Every version of the file, oldest first. */
    versions: [] as string[],
    /** Runs once, just before the next write: the moment another device gets in between. */
    beforeWrite: null as (() => Promise<void> | void) | null,

    async fetch(
      input: RequestInfo | URL,
      init: RequestInit = {},
    ): Promise<Response> {
      if (github.offline) throw new TypeError("Failed to fetch");
      const reply = (status: number, body: unknown = {}) =>
        new Response(JSON.stringify(body), { status });
      const path = new URL(String(input)).pathname;
      const sha = () =>
        github.versions.length ? `sha-${github.versions.length}` : undefined;

      if (new Headers(init.headers).get("Authorization") !== `Bearer ${token}`)
        return reply(401);
      if (path === `/repos/${repo}`)
        return reply(200, { private: github.isPrivate });
      const blob = new RegExp(`^/repos/${repo}/git/blobs/sha-(\\d+)$`).exec(
        path,
      );
      if (blob) return new Response(github.versions[Number(blob[1]) - 1]);
      if (path !== `/repos/${repo}/contents/personal-os.json`)
        return reply(404);

      if (init.method === "PUT") {
        const hook = github.beforeWrite;
        github.beforeWrite = null;
        await hook?.();
        if (github.readOnly) return reply(403);
        const body = JSON.parse(String(init.body));
        if (body.sha !== sha()) return reply(body.sha ? 409 : 422);
        github.versions.push(
          new TextDecoder().decode(
            Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0)),
          ),
        );
        return reply(200);
      }

      const latest = github.versions.at(-1);
      if (latest === undefined) return reply(404);
      const bytes = new TextEncoder().encode(latest);
      if (bytes.length > 1_000_000)
        return reply(200, { sha: sha(), encoding: "none", content: "" });
      const base64 = btoa(
        Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""),
      );
      // GitHub breaks the text into lines.
      return reply(200, {
        sha: sha(),
        encoding: "base64",
        content: base64.replace(/.{60}/g, "$&\n"),
      });
    },
  };
  return github;
}
