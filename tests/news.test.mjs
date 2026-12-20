import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import { runNews } from "../scripts/news-actions.mjs";
import { PGlite } from "@electric-sql/pglite";
import { deliver, drain, message } from "../scripts/news.mjs";

const read = (path) => readFileSync(path, "utf8");
const id = (n) => "a1000000-0000-4000-8000-" + String(n).padStart(12, "0");

test("manual Actions runner defaults to read-only and never launches enrollment", async () => {
  const calls = [];
  const rpc = async (name, args) => {
    calls.push([name, args]);
    if (name === "news_report") return { pending: 0 };
    return null;
  };
  const auth = async () => "synthetic";
  await runNews({ operation: "check" }, rpc, auth);
  assert.deepEqual(calls, [["news_report", { batch: "launch" }]]);
  const post = { title_ru: "Тема", title_en: "Subject", body_ru: "Новость", body_en: "News" };
  const input = { post_id: id(11), content: JSON.stringify(post) };
  for (const operation of ["launch", "publish", "resume"]) {
    await assert.rejects(runNews({ ...input, operation }, rpc, auth));
  }
  await assert.rejects(runNews({ operation: "resume", post_id: "launch", confirm: "true" }, rpc, auth));
  await runNews({ ...input, operation: "draft" }, rpc, auth);
  assert.deepEqual(calls[1], ["news_publish", { post_id: input.post_id, content: post, publish: false }]);
  await runNews({ ...input, operation: "publish", confirm: "true" }, rpc, auth);
  await runNews({ ...input, operation: "resume", confirm: "true" }, rpc, auth);
  assert.deepEqual(calls.slice(2).map(([name]) => name),
    ["news_publish", "news_claim", "news_report", "news_claim", "news_report"]);
  assert.equal(calls[2][1].publish, true);
});

test("news operations require the owner workflow on main and reject arbitrary RPCs", async () => {
  const claims = { repository_id: "1283629258", repository_owner_id: "206177337", actor_id: "206177337",
    environment: "news", event_name: "workflow_dispatch", ref: "refs/heads/main",
    workflow_ref: "Andrey-0101/ttrpg-website/.github/workflows/news.yml@refs/heads/main" };
  let payload = claims;
  const api = {};
  let requests = 0;
  const code = transpileModule(read("app/api/news/operations/route.ts"), {
    compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(code, { exports: api, Response, URL, require(name) {
    if (name === "jose") return { createRemoteJWKSet: () => ({}), jwtVerify: async () => ({ payload }) };
    return { createAdminClient: () => ({ rpc: async () => { requests++; return { data: {} }; } }) };
  } });
  const post = (name, batch = "launch") => api.POST(new Request("https://example.invalid", {
    method: "POST", headers: { authorization: "Bearer synthetic" }, body: JSON.stringify({ name, args: { batch } }),
  }));
  for (const key of Object.keys(claims)) {
    payload = { ...claims, [key]: "other" };
    assert.equal((await post("news_report")).status, 403);
  }
  payload = claims;
  for (const name of ["news_launch", "news_preference", "news_claim", "news_control"]) {
    assert.equal((await post(name)).status, 400);
  }
  assert.equal(requests, 0);
  assert.equal((await post("news_report")).status, 200);
  assert.equal(requests, 1);
});

test("News is first, localized and registration defaults off", () => {
  assert.match(read("components/site-header.tsx"), /<nav[^>]*>\s*<Link href="\/news"/);
  assert.match(read("app/[locale]/register/page.tsx"), /subscribe, setSubscribe\] = useState\(false\)/);
  assert.match(read("app/[locale]/account/page.tsx"), /login\?next=\/account/);
  for (const locale of ["ru", "en"]) {
    const copy = JSON.parse(read("messages/" + locale + ".json"));
    assert.equal(copy.News.empty, locale === "ru" ? "Отсутствие плохих новостей уже хорошие новости" : "No bad news is already good news.");
    const mail = message({ locale, token: id(9) }, "test");
    assert.ok(mail.html.includes("/" + locale + "/news/unsubscribe#" + id(9)));
    assert.ok(mail.html.includes("/" + locale + "/account"));
    assert.ok(mail.html.includes(copy.News.unsubscribe));
  }
});

test("private publication, registration, consent, retry and one-time launch", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz,
      raw_user_meta_data jsonb, created_at timestamptz default now());
  `);
  await db.exec(read("supabase/migrations/20261220042135_project_news.sql"));
  await db.exec(read("supabase/migrations/20261220045546_gmail_delivery_safety.sql"));
  async function call(name, ...values) {
    const args = values.map((_, i) => "$" + (i + 1)).join(",");
    return (await db.query("select public.news_" + name + "(" + args + ") as result", values)).rows[0]?.result;
  }
  const content = { title_ru: "Заголовок", title_en: "Title", body_ru: "Полный текст", body_en: "First\n<last>" };
  for (const n of [1,2,3,4,5,6,7]) {
    const meta = n === 4 || n === 5 ? { project_news: n === 4, news_locale: "en" } : {};
    await db.query(`insert into auth.users(id,email,email_confirmed_at,created_at,raw_user_meta_data)
      values($1,$2,$3,$4,$5)`, [id(n), n + "@example.invalid", [4,7].includes(n) ? null : new Date(),
      new Date(n < 4 || n === 7 ? "2020-01-01" : "2022-01-01"), JSON.stringify(meta)]);
  }
  await db.exec("insert into project_news.launch(cutoff) values ('2021-01-01')");
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(call("publish", id(11), content, true), { code: "42501" });
    await assert.rejects(call("preference", id(1), true, "en"), { code: "42501" });
    await assert.rejects(call("launch", 1), { code: "42501" });
    await assert.rejects(db.query("select * from project_news.preferences"), { code: "42501" });
  }
  await db.exec("set role service_role");
  assert.equal(await call("preference", id(4)), true);
  assert.equal(await call("preference", id(5)), false);
  assert.equal((await db.query("select * from public.news_feed()")).rows.length, 0);
  await call("publish", id(11), content, false);
  assert.equal((await db.query("select * from public.news_feed()")).rows.length, 0);
  await call("publish", id(11), content, true);
  assert.equal((await call("report", id(11))).total, 0);
  await db.exec("reset role");
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [id(4)]);
  await db.exec("set role service_role");
  await call("publish", id(12), content, true);
  await call("publish", id(12), content, true);
  await call("publish", id(12), { ...content, body_en: "edited" }, true);
  assert.equal((await call("report", id(12))).total, 1);
  const keys = [];
  const send = (job) => deliver(job, "synthetic", async (url, init) => {
    assert.equal(url, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    const email = Buffer.from(JSON.parse(init.body).raw, "base64url").toString();
    assert.match(email, /^From: TTRPG Hub <news@ttrpg.fans>\r\nTo: 4@example.invalid\r\n/);
    assert.ok(email.includes(Buffer.from("Title").toString("base64")));
    const parts = email.split("Content-Transfer-Encoding: base64\r\n\r\n").slice(1)
      .map(part => Buffer.from(part.split("\r\n--")[0], "base64").toString());
    assert.ok(parts[0].includes(content.body_en));
    assert.ok(parts[1].includes("&lt;last&gt;"));
    keys.push(email.match(/Message-ID: (.+)/)[1]);
    return keys.length === 1 ? new Response(null, { status: 429 }) : Response.json({ id: "ok" });
  });
  const rpc = (name, args) => call(name.slice(5), ...Object.values(args));
  const sleep = () => db.exec("update project_news.deliveries set available_at=now()");
  const report = await drain(id(12), rpc, send, sleep);
  assert.equal(report.accepted, 1);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  await call("preference", id(2), false, "ru");
  await call("preference", id(3), true, "en");
  assert.equal(await call("launch_count"), 1);
  await assert.rejects(call("launch", 2));
  await call("launch", 1);
  const job = await call("claim", "launch");
  assert.equal(job.email, "1@example.invalid");
  assert.equal(await call("claim", "launch"), null);
  await call("unsubscribe", job.token);
  await call("unsubscribe", job.token);
  await call("launch", 1);
  assert.equal((await call("report", "launch")).skipped, 1);
  assert.equal(await call("preference", id(1)), false);
  assert.equal(await call("preference", id(2)), false);
  assert.equal(await call("preference", id(3)), true);
  assert.equal(await call("preference", id(6)), false);
  await call("preference", id(1), true, "en");
  await call("unsubscribe", job.token);
  assert.equal(await call("preference", id(1)), true);
  await call("publish", id(13), content, true);
  await call("preference", id(1), false, "en");
  assert.equal((await call("report", id(13))).skipped, 1);
  const lost = await call("claim", id(13));
  assert.equal(await deliver(lost, "test", async () => { throw new Error("timeout"); }), "review");
  await sleep();
  const next = await call("claim", id(13));
  assert.notEqual(next?.id, lost.id);
  assert.equal((await call("report", id(13))).review, 1);
  assert.equal(message({ locale: "ru", token: id(1) }).text.split("\n")[0],
    "Вы автоматически подписаны на новости сайта ttrpg.fans");
});
