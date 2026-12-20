import { createRemoteJWKSet, jwtVerify } from "jose";
import { createAdminClient } from "@/utils/supabase/admin";

const issuer = "https://token.actions.githubusercontent.com";
const audience = "https://ttrpg.fans/api/news/operations";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
const headers = { "Cache-Control": "private, no-store" };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

async function authorize(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const { payload } = await jwtVerify(authorization.slice(7), keys, {
    issuer, audience, algorithms: ["RS256"], requiredClaims: ["exp", "iat"], maxTokenAge: "6m",
  });
  return payload.repository_id === "1283629258" && payload.repository_owner_id === "206177337" &&
    payload.actor_id === "206177337" && payload.environment === "news" &&
    payload.event_name === "workflow_dispatch" && payload.ref === "refs/heads/main" &&
    payload.workflow_ref === "Andrey-0101/ttrpg-website/.github/workflows/news.yml@refs/heads/main";
}

export async function POST(request: Request) {
  if (!await authorize(request).catch(() => false)) return new Response(null, { status: 403, headers });
  try {
    const { name, args } = await request.json();
    const admin = createAdminClient(10000);
    const invalid = () => new Response(null, { status: 400, headers });
    const reply = ({ data, error }: { data: unknown; error: unknown }) =>
      error ? new Response(null, { status: 503, headers }) : Response.json({ data }, { headers });

    switch (name) {
      case "news_report":
        if (args.batch !== "launch" && !uuid.test(args.batch)) return invalid();
        return reply(await admin.rpc(name, { batch: args.batch }));
      case "news_publish":
        if (!uuid.test(args.post_id) || typeof args.publish !== "boolean") return invalid();
        return reply(await admin.rpc(name, {
          post_id: args.post_id, content: args.content, publish: args.publish,
        }));
      case "news_claim":
        if (!uuid.test(args.batch)) return invalid();
        return reply(await admin.rpc(name, { batch: args.batch }));
      case "news_finish":
        if (!uuid.test(args.job_id) || !uuid.test(args.claim_id) ||
          !["accepted", "failed", "retry", "review"].includes(args.outcome)) return invalid();
        return reply(await admin.rpc(name, {
          job_id: args.job_id, claim_id: args.claim_id, outcome: args.outcome,
        }));
      default:
        return invalid();
    }
  } catch {
    return new Response(null, { status: 400, headers });
  }
}
