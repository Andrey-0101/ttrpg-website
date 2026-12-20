import { createHash, randomBytes } from "node:crypto";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const scope = "https://www.googleapis.com/auth/gmail.send";
const directory = join(homedir(), ".ttrpg-news");
const credentials = join(directory, "gmail.json");

async function exchange(fields) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams(fields), redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || result.scope !== scope || !result.access_token) throw new Error("OAuth failed");
  return result;
}

export async function gmailAccessToken() {
  const saved = process.env.GITHUB_ACTIONS === "true" ? {
    client_id: process.env.NEWS_CLIENT_ID,
    client_secret: process.env.NEWS_CLIENT_SECRET,
    refresh_token: process.env.NEWS_REFRESH_TOKEN,
  } : JSON.parse(await readFile(credentials, "utf8"));
  if (!saved.client_id || !saved.client_secret || !saved.refresh_token) throw new Error("Missing Gmail credentials");
  const result = await exchange({ ...saved, grant_type: "refresh_token" });
  return result.access_token;
}

async function authorize(file) {
  const { installed } = JSON.parse(await readFile(file, "utf8"));
  const { client_id, client_secret } = installed;
  const verifier = randomBytes(48).toString("base64url");
  const state = randomBytes(32).toString("hex");
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const redirect_uri = "http://127.0.0.1:" + server.address().port + "/";
  const params = new URLSearchParams({
    client_id, redirect_uri, response_type: "code", scope, access_type: "offline",
    prompt: "consent select_account", state, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  let timeout;
  try {
    const code = await new Promise((resolve, reject) => {
      timeout = setTimeout(reject, 300000);
      server.on("request", (request, response) => {
        const callback = new URL(request.url, redirect_uri);
        const query = callback.searchParams;
        if (callback.pathname !== "/" || query.get("state") !== state) {
          response.writeHead(400).end();
          return;
        }
        response.writeHead(200, { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
        response.end("Return to Codex to check authorization.");
        if (query.get("code")) resolve(query.get("code"));
        else reject();
      });
      const url = "https://accounts.google.com/o/oauth2/v2/auth?" + params;
      const open = process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open";
      execFile(open, [url]).on("error", reject);
    });
    const result = await exchange({ client_id, client_secret, code, redirect_uri,
      code_verifier: verifier, grant_type: "authorization_code" });
    if (!result.refresh_token) throw new Error("Offline access missing");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(credentials, JSON.stringify({ client_id, client_secret, refresh_token: result.refresh_token }),
      { mode: 0o600 });
    console.log("Gmail send-only OAuth complete.");
  } finally {
    clearTimeout(timeout);
    server.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  authorize(process.argv[2]).catch(() => {
    console.error("Gmail authorization failed. Check desktop client and consent.");
    process.exitCode = 1;
  });
}
