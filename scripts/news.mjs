import { readFile } from "node:fs/promises";
import { gmailAccessToken } from "./gmail-oauth.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";


const launch = {
  ru: {
    subject: "Новости сайта ttrpg.fans",
    body: "Вы автоматически подписаны на новости сайта ttrpg.fans",
    settings: "Управлять подпиской также можно в настройках аккаунта.",
    unsubscribe: "Отписаться", account: "Настройки аккаунта",
  },
  en: {
    subject: "News from ttrpg.fans",
    body: "You have been automatically subscribed to news from ttrpg.fans.",
    settings: "You can also manage your subscription in Account Settings.",
    unsubscribe: "Unsubscribe", account: "Account Settings",
  },
};

export function message(job) {
  const copy = launch[job.locale];
  const base = "https://ttrpg.fans/" + job.locale;
  const subject = job.subject ?? copy.subject;
  const body = job.body ?? copy.body;
  const unsubscribe = base + "/news/unsubscribe#" + job.token;
  const settings = base + "/account";
  const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return {
    from: "TTRPG Hub <news@ttrpg.fans>", to: job.email, subject,
    text: [body, copy.unsubscribe + " " + unsubscribe, "", copy.settings, copy.account + " " + settings].join("\n"),
    html: '<p>' + escape(body).replaceAll("\n", "<br>") + '</p><a href="' + unsubscribe + '">' +
      copy.unsubscribe + '</a><p>' + copy.settings + '</p><a href="' + settings + '">' + copy.account + '</a>',
  };
}

function mime(job) {
  const mail = message(job);
  if (!/^[^\s<>,;@]+@[^\s<>,;@]+$/u.test(mail.to)) throw new Error("Invalid recipient");
  const boundary = "news-" + job.id;
  const encode = (value) => Buffer.from(value).toString("base64");
  const words = Array.from(mail.subject).join("").match(/.{1,10}/gu) ?? [];
  const subject = words.map((part) => "=?UTF-8?B?" + encode(part) + "?=").join("\r\n ");
  const lines = [
    "From: " + mail.from, "To: " + mail.to, "Subject: " + subject,
    "Message-ID: <news-" + job.id + "@ttrpg.fans>", "MIME-Version: 1.0",
    'Content-Type: multipart/alternative; boundary="' + boundary + '"', "",
  ];
  for (const [type, body] of [["plain", mail.text], ["html", mail.html]]) {
    lines.push("--" + boundary, "Content-Type: text/" + type + "; charset=UTF-8",
      "Content-Transfer-Encoding: base64", "", ...encode(body).match(/.{1,76}/g));
  }
  lines.push("--" + boundary + "--", "");
  return Buffer.from(lines.join("\r\n")).toString("base64url");
}

export async function deliver(job, accessToken, request = fetch) {
  let raw;
  try {
    raw = mime(job);
  } catch {
    return "failed";
  }
  try {
    const response = await request("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST", signal: AbortSignal.timeout(15000), redirect: "error",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ raw }),
    });
    if (response.ok) return (await response.json()).id ? "accepted" : "review";
    if (response.status === 429) return "retry";
    if (response.status === 403) {
      const reason = (await response.json()).error?.errors?.[0]?.reason;
      if (["rateLimitExceeded", "userRateLimitExceeded"].includes(reason)) return "retry";
    }
    return response.status >= 500 || response.status === 408 ? "review" : "failed";
  } catch {
    // Gmail send has no idempotency key. A lost response can mean success.
    return "review";
  }
}

export async function drain(batch, rpc, send, sleep = wait) {
  const deadline = Date.now() + 10 * 60_000;
  while (Date.now() < deadline) {
    const job = await rpc("news_claim", { batch });
    if (!job) {
      const report = await rpc("news_report", { batch });
      if (!report.pending) return report;
      await sleep(2000);
      continue;
    }
    const outcome = await send(job);
    await rpc("news_finish", { job_id: job.id, claim_id: job.lease, outcome });
    await sleep(600);
  }
  return rpc("news_report", { batch });
}

async function main() {
  const [action, arg, confirmation] = process.argv.slice(2);
  const env = process.env;
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  async function rpc(name, args = {}) {
    const { data, error } = await admin.rpc(name, args);
    if (error) throw new Error("Database request failed");
    return data;
  }
  if (action === "count") return { eligible: await rpc("news_launch_count") };
  const accessToken = action === "draft" ? null : await gmailAccessToken();
  const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
  let batch;
  if (action === "draft" || action === "publish") {
    const content = JSON.parse(await readFile(arg, "utf8"));
    if (!uuid.test(content.id)) throw new Error("Missing stable post ID");
    await rpc("news_publish", { post_id: content.id, content, publish: action === "publish" });
    if (action === "draft") return { saved: true };
    batch = content.id;
  } else if (action === "control" && uuid.test(arg)) {
    await rpc("news_control", { test_account: env.NEWS_TEST_USER_ID, control_id: arg });
    batch = "control-" + arg;
  } else if (action === "launch" && /^\d+$/.test(arg) && confirmation === "--verified-production-mail-and-links") {
    const control = env.NEWS_CONTROL_ID;
    if (!uuid.test(control)) throw new Error("Missing control");
    const report = await rpc("news_report", { batch: "control-" + control });
    if (report.total !== 1 || report.accepted !== 1) throw new Error("Control not accepted");
    await rpc("news_launch", { expected: Number(arg) });
    batch = "launch";
  } else if (action === "resume" && (uuid.test(arg) || arg === "launch")) {
    batch = arg;
  } else {
    throw new Error("Invalid arguments");
  }
  return drain(batch, rpc, (job) => deliver(job, accessToken));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((report) => {
    console.log(JSON.stringify(report));
    if (report.failed || report.pending || report.review) process.exitCode = 1;
  }).catch(() => {
    console.error("News command failed. Check owner credentials, mail configuration, inputs and release gates.");
    process.exitCode = 1;
  });
}
