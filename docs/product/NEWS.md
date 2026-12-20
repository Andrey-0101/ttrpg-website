# Project news

The public pages are `/ru/news` and `/en/news`. The empty-state copy is UI only.
Registration records the unchecked or checked choice once. Delivery requires a
confirmed current account email. Account Settings saves the signed-in user's
choice and language. A previously issued unsubscribe link cannot undo a later
explicit resubscription. Only the confirmation button changes state.

## Owner commands

Run from a trusted operator shell with Node 24, installed project dependencies,
`NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SECRET_KEY` for the
intended project. Enable Gmail API on an internal Workspace project. Create a
Desktop OAuth client and run `node scripts/gmail-oauth.mjs PATH_TO_CLIENT_JSON`
outside any shared terminal with the downloaded file outside the repository.
Sign in as the mailbox with the verified news alias. Only gmail.send is requested.
Keep the refresh credential in the operator's private ~/.ttrpg-news directory.
No Google credential belongs in the frontend or deployment.

Prepare a local JSON file with a stable UUID `id` and four plain text strings
`title_ru`, `body_ru`, `title_en`, `body_en`. Use the same ID for every edit.

- `node scripts/news.mjs draft post.json` saves the text. Editing a published
  post updates its public text immediately.
- `node scripts/news.mjs publish post.json` publishes and sends the first
  published snapshot to eligible subscribers. Each delivery uses a separate
  request. A retry with the same ID continues its queue.
- `node scripts/news.mjs resume POST_UUID` continues after interruption.
  Each run processes up to ten minutes of work. Check the aggregate report.
  Explicit rate limits retry automatically. A timeout, server error or abandoned
  send lease goes to review. Check Sent by Message-ID before resolving it.
  A stable Message-ID assists reconciliation and provides no deduplication guarantee.
  A request already submitted to the provider cannot be recalled.

## One-time rollout

The fixed Production cutoff is 2026-12-20 04:32:06.763 UTC. Never reset it
when switching mail providers. Preserve every explicit opt-in and opt-out.

1. Verify public pages, sign-in and settings on Production. Opt in a confirmed
   test account. Set `NEWS_TEST_USER_ID` to its UUID and `NEWS_CONTROL_ID` to
   a fresh UUID for this test. Run `node scripts/news.mjs control CONTROL_UUID`
   with that same control ID. Check one acceptance and receipt, both links,
   signed-out confirmation and the authenticated settings return.
2. Run `node scripts/news.mjs count` and report the eligible count before launch.
   The default for older accounts without a stored language is Russian.
3. Only after all checks succeed, run
   `node scripts/news.mjs launch COUNT --verified-production-mail-and-links`.
   The transaction stops if the count changed. Only newly enrolled accounts
   get the launch message. Use `node scripts/news.mjs resume launch` after
   interruption. Repeating launch cannot enroll another cohort.

The database migration, deployment, registration and site visits never run
the launch operation. Campaign roles have no publishing or mailing privileges.
