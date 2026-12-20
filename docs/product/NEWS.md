# Project news

**News / Новости** is the first item in the main navigation. Anyone can read
`/ru/news` and `/en/news`. The empty-state message is never published or emailed.

Registration offers an unchecked subscription box. New users receive news only
after opting in and confirming their email. Anyone signed in can change their
own preference in Account Settings, independently of campaign membership.
Delivery uses the current confirmed account address and the language saved
at registration or when changing the preference.

Each email links to Account Settings and a separate unsubscribe page. Guests
sign in before returning to settings. Unsubscribing requires no login. Opening
the link leaves the subscription active until the recipient confirms. This
also skips outstanding mail. A later opt-in invalidates the old link.

## Production releases on 20 December 2026

- [PR #87](https://github.com/Andrey-0101/ttrpg-website/pull/87) shipped the public bilingual feed, registration and account preferences, and confirmed unsubscribe from email.
- [PR #88](https://github.com/Andrey-0101/ttrpg-website/pull/88) enabled delivery from `TTRPG Hub <news@ttrpg.fans>` through the Google Workspace Gmail API. OAuth grants only `gmail.send`. Google Cloud paid billing was not enabled.
- [PR #89](https://github.com/Andrey-0101/ttrpg-website/pull/89) moved routine operation to GitHub Actions at `e7186186f58643e8791a952877be247baf9cafb9`. The [successful cloud check](https://github.com/Andrey-0101/ttrpg-website/actions/runs/50601884450) verified Gmail authorization and read the existing totals without sending mail. The owner's laptop can be offline. Local execution remains a recovery option.

The **one-time rollout is complete**. The fixed registration cutoff was
`2026-12-20 04:32:06.763 UTC`. The operation subscribed 9 accounts and Google
accepted 9 individual messages. There were zero duplicates, skips, failures,
pending deliveries or cases awaiting review. Do not rerun enrollment.

The separate control message reached the recipient's Gmail Inbox. The sender,
both links and signed-out unsubscribe were verified. Inbox delivery for the
nine launch messages was not checked individually.

## Owner workflow

Open [Actions → TTRPG News](https://github.com/Andrey-0101/ttrpg-website/actions/workflows/news.yml)
and select **Run workflow** on `main`. Only the repository
owner may dispatch. Use a fresh UUID per post and retain it for edits and retries.
Inputs on this public repository must contain only public-ready copy and IDs.
Keep addresses, personal drafts, keys and tokens out of workflow inputs and logs.

| Operation | Required inputs | Result |
|---|---|---|
| `check` (default) | None | Refreshes Gmail authorization and reads historical launch totals. Sends nothing. |
| `draft` | `post_id`, `content` | Saves a new draft without sending. For an already published ID, edits the public text immediately. |
| `publish` | `post_id`, `content`, `confirm` | Publishes the news and starts sending the title and full text to active subscribers. |
| `resume` | `post_id`, `confirm` | Continues the existing queue without editing the post. |
| `report` | `post_id` | Returns aggregate delivery counts for that post. |

Only first publication queues a mailing. Editing or publishing the same ID again
does not resend accepted messages. A repeat `publish` can finish outstanding
deliveries using the original text. The worker checks eligibility again before
each send. Use `draft` with the existing ID for a text-only correction.

Paste the following structure into **content**, with newlines escaped as \n in JSON.

```json
{"title_ru":"Заголовок","body_ru":"Полный текст","title_en":"Title","body_en":"Full text"}
```

Wait for the running operation to finish before scheduling another one. GitHub
can replace an older pending run in the same concurrency group. Each run processes
up to ten minutes of work. Check the final aggregate counts. Explicit rate limits
retry automatically. A timeout, server error or abandoned send lease goes to
review. Check the Workspace sender's Gmail **Sent** folder by Message-ID before
resolving it. A stable Message-ID alone does not guarantee deduplication.
The `accepted` count records messages Google accepted for sending. It does
not confirm delivery to the recipient's Inbox.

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

The proposed [site administration module](ROADMAP.md#админка-сайта) is deferred.
