import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { gmailAccessToken } from "./gmail-oauth.mjs";
import { deliver, drain } from "./news.mjs";

const endpoint = "https://ttrpg.fans/api/news/operations";
let identity;
let refreshAt = 0;

async function rpc(name, args) {
  if (Date.now() >= refreshAt) {
    const url = new URL(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);
    url.searchParams.set("audience", endpoint);
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN },
      redirect: "error", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("identity");
    identity = (await response.json()).value;
    refreshAt = Date.now() + 180000;
  }
  const response = await fetch(endpoint, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { Authorization: "Bearer " + identity, "Content-Type": "application/json" },
    body: JSON.stringify({ name, args }),
  });
  if (!response.ok) throw new Error("operation " + response.status);
  return (await response.json()).data;
}

export async function runNews(inputs, call = rpc, authorize = gmailAccessToken, send = deliver) {
  const { operation, content, confirm } = inputs;
  if (operation === "check") {
    await authorize();
    return { gmailSendOnly: true, previousLaunch: await call("news_report", { batch: "launch" }) };
  }
  const batch = inputs.post_id?.trim().toLowerCase();
  if (!batch || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(batch)) throw new Error("post_id");
  if (operation === "report") return call("news_report", { batch });
  if (!["draft", "publish", "resume"].includes(operation)) throw new Error("operation");
  const sending = operation !== "draft";
  if (sending && confirm !== "true") throw new Error("confirmation");
  const token = sending ? await authorize() : null;
  if (operation !== "resume") {
    const post = JSON.parse(content);
    for (const field of ["title_ru", "title_en", "body_ru", "body_en"]) {
      if (typeof post[field] !== "string" || !post[field].trim()) throw new Error("content");
    }
    await call("news_publish", { post_id: batch, content: post, publish: sending });
    if (!sending) return { saved: true };
  }
  return drain(batch, call, (job) => send(job, token));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, "utf8"));
    const report = await runNews(event.inputs);
    console.log(JSON.stringify(report));
    if (report.failed || report.pending || report.review) process.exitCode = 1;
  } catch (error) {
    const reason = /^(identity|operation( \d{3})?|confirmation|post_id|content|OAuth failed|Missing Gmail credentials)$/.test(error.message)
      ? error.message : "check inputs and service availability";
    console.error("News operation failed: " + reason);
    process.exitCode = 1;
  }
}
