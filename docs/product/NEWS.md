# Project news

The public pages are `/ru/news` and `/en/news`. The empty-state copy is UI only.
Registration records the unchecked or checked choice once. Delivery requires a
confirmed current account email. Account Settings saves the signed-in user's
choice and language. A previously issued unsubscribe link cannot undo a later
explicit resubscription. Only the confirmation button changes state.

## Owner workflow

Open **Actions → TTRPG News → Run workflow** on `main`. Only the repository
owner may dispatch. Use a fresh UUID per post and retain it for edits and retries.
Inputs on this public repository must contain only public-ready copy and IDs.
Keep addresses, personal drafts, keys and tokens out of workflow inputs and logs.

- `check` refreshes Gmail send-only authorization and reads the previous launch
  totals. It sends nothing and performs no enrollment.
- `draft` saves the post ID and content without sending. Using an already
  published ID edits its public copy immediately.
- `publish` requires the ID, complete content and confirmation. First publication
  snapshots the text for each subscriber. Reusing the ID edits the site and drains
  any unfinished queue without creating another mailing.
- `resume` requires the ID and confirmation. It continues delivery without editing.
- `report` takes the ID and returns aggregate queue counts.

Paste the following structure into **content**, with newlines escaped as \n in JSON.

```json
{"title_ru":"Заголовок","body_ru":"Полный текст","title_en":"Title","body_en":"Full text"}
```

Wait for the running operation to finish before scheduling another one. GitHub
can replace an older pending run in the same concurrency group. Each run processes
up to ten minutes of work. Check the final aggregate counts. Explicit rate limits
retry automatically. A timeout, server error or abandoned send lease goes to
review. Check Sent by Message-ID before resolving it. A stable Message-ID alone
does not guarantee deduplication.

## Deployment and recovery

The standard Linux runner uses the protected `news` environment, restricted to
the main branch. The Gmail Desktop OAuth credentials are separate environment
secrets named `NEWS_CLIENT_ID`, `NEWS_CLIENT_SECRET` and `NEWS_REFRESH_TOKEN`.
For reauthorization run `node scripts/gmail-oauth.mjs PATH_TO_CLIENT_JSON`
on a trusted machine with the Workspace sender. Transfer the three fields from
the resulting private file to the environment secrets via standard input.
Routine runs require no local files. Local operator commands remain available
for recovery.

The site verifies short-lived GitHub OIDC tokens for the exact owner, repository,
workflow, environment, event, branch and audience. Its server-only Supabase key
stays on the site. If the owner, repository, workflow path or domain changes,
review the identity checks before the next dispatch.

The one-time rollout completed for the fixed cutoff 2026-12-20 04:32:06.763 UTC.
Cloud dispatch allows only aggregate reads for that historical batch.
