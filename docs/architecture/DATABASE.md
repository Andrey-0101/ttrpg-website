# Database, RLS, and Storage

## Status

Production application release baseline after PR #74 (documentation-only commits may follow):

```text
main
b5f20bfc2b8c025644375ae41e687d692d899c83
```

Repository migrations (the first thirty describe the historical Production baseline above):

```text
supabase/migrations/20260630143000_initial_schema.sql
supabase/migrations/20260702150000_character_portraits.sql
supabase/migrations/20260709150000_campaign_foundation.sql
supabase/migrations/20260709163000_fix_campaign_select_policy.sql
supabase/migrations/20260709170000_fix_campaign_character_trigger_security.sql
supabase/migrations/20260722103835_personal_dice_persistence.sql
supabase/migrations/20260822190351_campaign_video_data_foundation.sql
supabase/migrations/20260823143856_harden_campaign_database_grants.sql
supabase/migrations/20260902132447_allow_completed_campaign_image_cleanup.sql
supabase/migrations/20260903000242_campaign_gallery_categories.sql
supabase/migrations/20260905171520_make_personal_roll_history_extensible.sql
supabase/migrations/20260907114535_scope_personal_roll_history_by_kind.sql
supabase/migrations/20260908094324_scope_coc_personal_roll_history.sql
supabase/migrations/20260910122247_game_sessions_and_journal.sql
supabase/migrations/20260911120000_campaign_dice_journal.sql
supabase/migrations/20260911120001_bind_campaign_dice_to_expected_session.sql
supabase/migrations/20260911121613_publish_game_session_state_realtime.sql
supabase/migrations/20261002160849_game_room_character_invariants.sql
supabase/migrations/20261004112908_personal_campaign_notes.sql
supabase/migrations/20261004121513_index_personal_notes_campaign.sql
supabase/migrations/20261004151918_campaign_membership_realtime_signal.sql
supabase/migrations/20261004161535_character_assignment_gm_read_access.sql
supabase/migrations/20261004161539_remove_character_visibility.sql
supabase/migrations/20261007130732_developer_game_room_diagnostics.sql
supabase/migrations/20261007130739_diagnostic_autonomous_cleanup.sql
supabase/migrations/20261007132201_diagnostic_registry_hardening.sql
supabase/migrations/20261007133704_diagnostic_completion_guards.sql
supabase/migrations/20261007135836_diagnostic_role_audit_indexes.sql
supabase/migrations/20261007141821_diagnostic_control_visibility.sql
supabase/migrations/20261014102003_handle_diagnostic_dispatch_null.sql
supabase/migrations/20261108152609_campaign_video_participant_names.sql
supabase/migrations/20261108163016_campaign_gallery_organization.sql
supabase/migrations/20261108235143_campaign_overview_roster_names.sql
supabase/migrations/20261122150757_campaign_gallery_thumbnail_cache.sql
supabase/migrations/20261220042135_project_news.sql
supabase/migrations/20261220045546_gmail_delivery_safety.sql
```

The private `project_news` schema stores bilingual posts, account preferences,
the fixed launch boundary and individual deliveries. The Gmail safety migration
holds uncertain sends for review. The [news workflow](../product/NEWS.md)
can read historical launch totals but cannot repeat enrollment.

The first thirty migrations define the Production release schema after Phase 4G, membership/character-access maintenance, Developer Diagnostics rollout and the PR #74 null-handling fix. The first Phase 4D2 migration creates `game_sessions`, `game_session_journal_events`, lifecycle RPCs, participant-readable RLS, Journal-write guards, and the autonomous `pg_cron` expiry job. The next migration adds the service-role-only authoritative Campaign Dice writer and publishes Journal events through Supabase Realtime. The binding migration replaces that RPC signature with an exact expected Game Session ID so an in-flight roll cannot attach to a newly started session. `20260911121613_publish_game_session_state_realtime.sql` idempotently adds `game_sessions` to the `supabase_realtime` publication so Start/End state propagates in realtime.

The earlier Phase 4D1 combined-CoC migration preserves the generic personal-history table and RPC signature, changes prospective CoC pruning to the newest six rows total across both CoC kinds, and leaves VtM and Custom at six rows per kind. No existing rows were bulk-rewritten. The application registry remains authoritative for supported personal kinds and versions.

Applied migrations must never be edited. Any later schema, policy, function, trigger, or Storage change requires a new migration.

`20261108163016_campaign_gallery_organization.sql` is an additive migration verified
on isolated synthetic PostgreSQL data. Apply it before activating the new client:
the existing client remains compatible, while the new GM organizer
requires the new tables/RPCs and shows a retryable load error if they are unavailable.

Historical completed character-access release used the required split sequence: apply `20261004161535_character_assignment_gm_read_access.sql` first (authorization/linking/trigger transition, legacy column retained), activate and verify the exact visibility-free app as READY on `ttrpg.fans`, then apply `20261004161539_remove_character_visibility.sql` (constraint and column removal, no CASCADE). Do not batch these two steps against the old application. A CLI workdir containing the unchanged applied migration history plus only the expand migration can safely stage the first step; verify its file hashes and pending migration list before applying. Neither migration rewrites characters, timestamps or assignments. Generated types are regenerated from the resulting schema, never manually edited. Historical migrations still contain the old model intentionally.

The focused Game Room membership maintenance migration adds `campaign_membership_signals` (`campaign_id` primary key/cascade campaign FK, `revision` bigint). A private, non-client-callable trigger function increments/upserts the signal after member INSERT/UPDATE/DELETE; it does not change campaign metadata, invitation rules or existing lifecycle RPCs. The signal table has participant-readable RLS through `current_user_can_access_campaign`, authenticated SELECT only, and no anonymous/direct authenticated mutation access. It is added to `supabase_realtime` alongside the existing Session/Journal tables. Clients consume INSERT/UPDATE only as invalidation and fetch the canonical directory through an authenticated, campaign-RLS-protected no-store endpoint. Raw `campaign_members` is not published, avoiding DELETE payload exposure of internal member IDs. No existing rows are backfilled or rewritten. Generated types were regenerated by the CLI, not edited manually.

### Additive participant-label release

The additive participant-label release migration `20261108152609_campaign_video_participant_names.sql`
adds `get_campaign_video_character_names(target_campaign_id)` returning only `participant_id`
and `character_name`. It derives identity from `auth.uid()` and permits the exact GM/current
member. Only active, same-system, owner-matching Player assignments contribute names.
Completed campaign directories remain readable but return no assigned-character names.

The public RPC is SECURITY INVOKER. Its SECURITY DEFINER implementation has an empty
search_path in the dedicated, non-exposed `campaign_video_labels` schema with explicit
authenticated-only USAGE/EXECUTE. The existing `private` schema stays closed. Anonymous
and service-role execution is not granted. No table, sheet, portrait, RLS or Storage
permission is widened; existing rows are not rewritten and translated labels are not persisted.

Triggers extend `campaign_membership_signals` for profile `display_name` changes,
assignment INSERT/UPDATE/DELETE and assigned-character `name` changes. Signals contain
only campaign ID/revision. Profile changes cover GM and Player campaigns; unassigned
character changes do not fan out. Clients discard superseded in-flight responses and read again.

Release order: rollback-only local synthetic tests, Production target/pending-history check,
application of only this backward-compatible migration, then the dependent checked PR/Git
deployment. The old application stays compatible. The new RPC type is generated from
the migrated local database; existing generated declarations are preserved.

### Supabase projects

Production uses project `ttrpg-website`, ref `nryzkqwcnbbneazaksgh`, for `ttrpg.fans`.

The separate test project `ttrpg-website-m4e-test`, ref `sijgmybepesinijyspjm`, is intentionally retained pending a future cleanup decision. Do not delete, pause, or modify it, and do not claim it is safe to remove. No keys or secret values are recorded here.

## Generated types

Generated public-schema types are stored in:

```text
types/database.types.ts
```

Do not edit generated types manually.

After an intentional schema change:

1. create and review a new migration;
2. run migration preflight;
3. apply and verify the migration in the intended environment;
4. regenerate database types from the linked schema;
5. review the type diff;
6. update Supabase client/query code;
7. run build and security checks;
8. update this document.

Browser and server Supabase clients use the generated `Database` generic.

## Current tables

### `public.profiles`

| Column | State |
|---|---|
| `id` | UUID primary key; references `auth.users.id`; cascade delete |
| `username` | nullable text; unique |
| `display_name` | nullable text |
| `bio` | nullable text |
| `avatar_url` | nullable text |
| `created_at` | non-null timestamptz; default `now()` |

A trigger creates a profile row for a new Auth user.

### `public.characters`

| Column | State |
|---|---|
| `id` | UUID primary key; default `gen_random_uuid()` |
| `owner_id` | non-null UUID; references `auth.users.id`; cascade delete |
| `name` | non-null text |
| `game_system` | non-null text |
| `description` | nullable text |
| `portrait_url` | nullable text; current private portraits store a Storage path |
| `sheet_data` | non-null JSONB; default `{}` |
| `created_at` | non-null timestamptz; default `now()` |
| `updated_at` | non-null timestamptz; default `now()` |

No visibility column or constraint remains after contract cleanup. Characters are owner-private; only an exact eligible active campaign assignment adds GM read-only access. Existing legacy values do not confer any grandfathered public or participant access.

### `public.campaigns`

| Column | State |
|---|---|
| `id` | UUID primary key |
| `game_master_id` | non-null Auth user; cascade delete |
| `game_system` | non-null text; immutable after creation |
| `name` | non-null trimmed text; 1–120 characters |
| `description` | nullable text; maximum 4,000 characters |
| `status` | `active` or `completed` |
| `created_at` | non-null timestamptz |
| `updated_at` | non-null timestamptz |

Rules:

- creator must be the Game Master;
- `game_master_id` is immutable;
- there is exactly one Game Master;
- completed campaigns are read-only except deletion by the Game Master;
- completion revokes open invitations and closes active character assignments.

### `public.campaign_members`

| Column | State |
|---|---|
| `campaign_id` | part of composite primary key; cascade delete |
| `user_id` | part of composite primary key; cascade delete |
| `joined_at` | non-null timestamptz |
| `display_order` | non-null smallint from 1 through 6; unique per campaign with deferrable enforcement |

Every row is a Player.

The Game Master is never duplicated in this table.

Direct client insertion is not allowed. Membership is created by secure invitation acceptance.

Invitation acceptance locks the campaign, assigns the lowest free position, and rejects a seventh Player without consuming the invitation. Removing a Player leaves sparse positions until the Game Master uses the atomic reorder function.

### `public.campaign_invitations`

| Column | State |
|---|---|
| `id` | UUID primary key |
| `campaign_id` | non-null; cascade delete |
| `created_by` | non-null Auth user |
| `token_hash` | non-null unique text |
| `expires_at` | non-null timestamptz |
| `accepted_at` | nullable timestamptz |
| `accepted_by` | nullable Auth user |
| `revoked_at` | nullable timestamptz |
| `created_at` | non-null timestamptz |

Only a token hash is stored. The raw token is returned only at creation.

Terminal-state constraints prevent an invitation from being both accepted and revoked.

### `public.campaign_characters`

| Column | State |
|---|---|
| `id` | UUID primary key |
| `campaign_id` | non-null; cascade delete |
| `character_id` | non-null; cascade delete |
| `linked_by` | non-null Auth user |
| `linked_at` | non-null timestamptz |
| `unlinked_at` | nullable timestamptz |

A partial unique index allows only one active campaign assignment per character.

Historical unlinked rows may remain.

### `public.personal_roll_history`

| Column | State |
|---|---|
| `id` | UUID primary key |
| `owner_id` | non-null Auth user; cascade delete |
| `client_roll_id` | non-null client-generated UUID; unique per owner |
| `sequence_number` | unique generated identity used for stable newest-first ordering |
| `roller_kind` | non-null text envelope discriminator |
| `schema_version` | non-null positive smallint envelope version |
| `request_data` | non-null JSON object; maximum serialized size 16 KiB |
| `result_data` | non-null JSON object; maximum serialized size 64 KiB |
| `created_at` | non-null timestamptz |

The owner-scoped recording function is idempotent for an identical `client_roll_id` payload and serializes writes per owner. Prospective retention is six rows per roller-page scope: six VtM, six Custom, and six total across CoC Percentile plus CoC Other Dice. This supports one current result plus five previous results for each page scope. Delete-one, clear-all, and scoped-clear functions are generic and owner-scoped. RLS keeps history private to its owner. Optional normalized Custom and CoC roll labels live as backward-compatible `request_data` JSON metadata; VtM retains its existing nested request label.

Production accepts syntactically valid future `roller_kind` values and positive schema versions through the deployed Phase 4D1 envelope migration. The current application registry supports only version 1 of:

```text
vtm_v5
custom_dice_pool
coc_7e_percentile
coc_7e_other_dice
```

Application persistence revalidates and canonicalizes supported payloads. Malformed, unknown-kind, or unsupported-version rows are skipped safely rather than rendered or trusted.

### Campaign video foundation tables

| Table | Purpose |
|---|---|
| `campaign_player_publication_permissions` | sparse per-Player audio/video prohibitions; row absence means both are allowed |
| `campaign_media_groups` | persistent ordered Player-only groups |
| `campaign_media_group_members` | zero-or-one group assignment for each Player in a campaign |
| `campaign_media_restrictions` | directed `audio` or `video` blocks between groups and the separate GM endpoint |
| `campaign_images` | private image metadata, immutable Gallery category, exact object name, MIME, byte size, and visibility |
| `campaign_image_thumbnails` | server-only cache of bounded WebP previews by image ID and Storage object version, with cascade on image deletion |
| `campaign_image_recipients` | selected active Player recipients for an image |
| `campaign_video_audit_log` | immutable, constrained administrative audit records |

The foundation is provider-neutral. It does not persist LiveKit rooms, tokens, connections, session-only overrides, or media state.

### Campaign Overview roster projection

`20261108235143_campaign_overview_roster_names.sql` adds a read-only projection,
independent of Gallery organization. The non-exposed `campaign_roster_labels` schema
contains an empty-search-path, stable definer function; its authenticated public
invoker wrapper is `get_campaign_roster_players(target_campaign_id)`.

Every call derives the viewer from `auth.uid()` and checks the existing campaign
roster access rule: exact GM or current member, including completed campaigns.
Anonymous users, outsiders and removed members are denied. Only that campaign's
Player memberships are joined to profiles and Auth. The ordered result contains
`participant_id`, `display_label`, `joined_at`: trimmed `profiles.display_name`
first, otherwise current `auth.users.email`. Whitespace trimming matches interface
`trim()`. A genuinely chosen `Campaign Player` value is preserved, not rewritten.

There are no Auth table grants, exposed Auth records, email copies in profiles,
new persisted fields, or changes to existing RLS/membership/character policies.
The server loader forwards only the three required UI fields and treats unavailable
labels as a retryable load error. The GM card and video directory do not use this
email fallback. No email history is added; a confirmed account-email change affects
the next roster load. Apply the additive migration before activating the roster
client.

`npm run test:roster` covers the real component/loader and an isolated PostgreSQL
WASM database with synthetic Auth/Storage primitives and actual application
migrations. No remote accounts or retained test project are required.

### Gallery organization model

`campaign_gallery_folders` contains an ID, campaign, fixed category and display name;
there is no parent-folder field. `campaign_gallery_locations` has `image_id` as its
primary key, plus campaign, category and folder. Absence of a location row means the
category root. Existing images are not rewritten. Composite foreign keys require
both the image and its folder to belong to the same campaign and category; support
indexes cover the referencing keys. The existing category-immutability trigger remains.

Both tables have GM-only SELECT RLS, including read access to completed campaigns.
Only the active campaign GM can mutate them. Explicit column grants allow folder
creation/name updates and image-location insertion/folder updates/deletion; there
is no folder DELETE grant. Existing image grants and visibility/recipient policies
are unchanged. No folder or location metadata is added to Player image responses.

The authenticated, `SECURITY INVOKER`, empty-search-path RPCs are
`save_campaign_gallery_folder`, `rename_campaign_gallery_image` and
`move_campaign_gallery_image`. They retain RLS, derive the actor from `auth.uid()`,
lock/recheck the active campaign and never access Storage. Names trim the explicit
ECMAScript whitespace set, reject empty/control-character values and allow at most
255 Unicode characters, matching client validation. Image renaming updates only
`display_name`; moving changes only the location relation. Active-only triggers also
protect direct table writes and preserve cascade cleanup.

`npm run test:gallery` runs focused UI/hook regressions and real PostgreSQL WASM
checks against the relevant actual historical migrations plus this migration.
Only Auth/Storage platform primitives are synthetic. These tests require no URL,
credentials, Docker service, or hosted project, and do not replace hosted acceptance.

### Game Session and Journal tables

| Table | Purpose |
|---|---|
| `game_sessions` | persistent campaign session lifecycle, GM starter, start/end timestamps, presence deadline, and terminal reason |
| `game_session_journal_events` | event envelope scoped by required `game_session_id`; no campaign-global Journal row exists |

`game_sessions_one_active_per_campaign_idx` is a partial unique index over unended rows. `start_game_session(uuid)`, `end_game_session(uuid)`, and `renew_game_session_presence(uuid)` are authenticated RPCs that derive the GM from `auth.uid()` and lock the campaign/session boundary. A renewal after deadline closes rather than resurrects the session. The private `expire_game_sessions()` function closes expired rows, and the `expire-stale-game-sessions` one-minute `pg_cron` job invokes it autonomously. The Game Room renews presence approximately every 30 minutes against a 60-minute database deadline. Campaign completion reuses the existing completion trigger to close an active session with `campaign_completed`.

Both tables use participant-readable RLS. Authenticated clients have SELECT only; they cannot directly insert, update, or delete either table. Journal inserts additionally pass a trigger that requires the referenced session and campaign to remain active and the recorded actor to be a current campaign participant. Campaign Dice uses the service-role-only `record_campaign_dice_roll(uuid, uuid, uuid, text, jsonb, jsonb)` RPC: the trusted server supplies the exact session it resolved, and the function locks and revalidates that session without rebinding to a newer one. Supabase Realtime publishes both Journal inserts and Game Session state changes; LiveKit is not part of this delivery path.

## Indexes and consistency rules

Campaign Foundation includes indexes for:

- campaigns by Game Master;
- memberships by user;
- invitations by campaign;
- open invitations by campaign and expiry;
- assignments by campaign;
- assignments by character;
- one active assignment per character.

Database triggers and functions enforce:

- immutable campaign identity, Game Master, game system, and creation time;
- active-to-completed lifecycle rules;
- no GM membership row;
- invitation creator and immutable invitation identity;
- valid campaign/character linking;
- owner participation;
- current Player assignment ownership, excluding GM;
- game-system match;
- automatic invitation revocation on completion;
- automatic assignment unlinking on completion or member removal;
- automatic assignment unlinking on an incompatible game-system change, preserving active Game Session locks;
- one active character per Player and per character, and no deletion of actively linked characters.

`characters.updated_at` is still maintained by application writes rather than a dedicated generic trigger.

## Row Level Security

RLS is enabled on:

```text
profiles
characters
custom_dice_presets
personal_roll_history
game_sessions
game_session_journal_events
campaign_note_entries
campaigns
campaign_members
campaign_invitations
campaign_characters
campaign_player_publication_permissions
campaign_media_groups
campaign_media_group_members
campaign_media_restrictions
campaign_images
campaign_image_recipients
campaign_video_audit_log
```

### Profiles

- authenticated users may read profiles;
- a user may update only their own profile.

### Characters

Owner policies permit the owner to:

- insert;
- select;
- update;
- delete.

A GM SELECT policy additionally permits read-only access when `current_user_can_view_campaign_character(id)` returns true: exact campaign GM, active campaign and assignment, matching system, owner equals `linked_by`, and owner remains a current Player. Other Players receive no additional sheet access.

No campaign policy grants update or delete access to a Game Master or another Player.

No public character policy or persisted visibility mode exists. Ordinary character list/editor routes explicitly filter owner ID; assignment-derived SELECT never grants owner editing rights to GM.

### Campaigns

- participants may select;
- an authenticated user may create a campaign only with themselves as Game Master;
- only the Game Master may update an active campaign;
- only the Game Master may delete.

The corrective migration `20260709163000_fix_campaign_select_policy.sql` makes the creating Game Master visible through `INSERT ... RETURNING` by checking the current row directly.

### Memberships

- campaign participants may read the Player list;
- the Game Master may remove a Player;
- a Player may remove only their own membership;
- direct insertion is denied.
- membership insert and delete are rejected by database triggers after completion;
- display order changes use the exact-set, GM-only reorder function.

### Invitations

- only the Game Master may list invitation metadata;
- secure functions create, accept, and revoke invitations;
- raw token hashes are not exposed to ordinary authenticated clients.

### Character assignments

- campaign participants may read active and historical assignment rows permitted by policy;
- an eligible owner may link their own character;
- the owner or Game Master may close an active assignment;
- ordinary clients cannot reopen a closed assignment.

## Campaign authorization helpers

Current functions include helpers for:

```text
current_user_is_campaign_game_master(uuid)
current_user_is_campaign_player(uuid)
current_user_can_access_campaign(uuid)
current_user_can_view_campaign_character(uuid)
current_user_can_view_campaign_portrait(text)
current_user_is_active_campaign_game_master(uuid)
current_user_is_active_campaign_player(uuid)
current_user_can_access_active_campaign(uuid)
current_user_can_read_campaign_image_object(text)
current_user_can_upload_campaign_image_object(text)
```

Invitation RPCs:

```text
create_campaign_invitation(uuid)
accept_campaign_invitation(text)
revoke_campaign_invitation(uuid)
reorder_campaign_players(uuid, uuid[])
reorder_campaign_media_groups(uuid, uuid[])
set_campaign_image_visibility(uuid, text, uuid[])
```

Integrity and lifecycle functions support campaign updates, invitations, memberships, assignments, completion, member removal, and character eligibility changes.

The campaign-character integrity function is `SECURITY DEFINER` with an empty search path and fully qualified objects so it can lock protected rows while still applying explicit integrity checks. This was added by `20260709170000_fix_campaign_character_trigger_security.sql`.

## Current character access

| Actor | Actual access |
|---|---|
| Owner | Own CRUD and portraits, subject to existing linked-deletion/assignment locks |
| Exact active campaign GM | Read-only eligible linked sheet and portrait |
| Other Players, removed viewers, outsiders, anonymous users | No access to another owner's sheet or portrait |

Linking requires no sharing setting. Ending an assignment or campaign ends GM-derived read access; the owner's own access remains intact. No historical sheet-sharing archive is added.

## Storage

### Bucket

```text
character-portraits
```

Configuration:

| Property | Value |
|---|---|
| Public | false |
| Maximum object size | 5,242,880 bytes |
| Allowed MIME types | `image/jpeg`, `image/png`, `image/webp` |

### Object path

```text
USER_ID/CHARACTER_ID/UNIQUE_FILE_NAME
```

### Policies

Owner-folder policies permit authenticated owners to:

- SELECT;
- INSERT;
- UPDATE;
- DELETE.

Only the exact eligible campaign GM receives additional SELECT access when:

- the bucket is `character-portraits`;
- path owner ID matches the character owner;
- path character ID matches the character;
- the campaign-aware character helper authorizes the viewer.

Upload, replacement, and deletion remain owner-only.

### Display

Private portraits are displayed through signed URLs.

Current signed URL lifetime:

```text
3600 seconds
```

Legacy `http://` and `https://` values in `portrait_url` are treated as external URLs. Other values are treated as private Storage paths.

### Campaign images

`campaign-images` is a second private bucket with the same exact 5 MiB (`5,242,880` byte) ceiling and JPEG, PNG, and WebP allowlist. Its required object contract is:

```text
CAMPAIGN_UUID/IMAGE_UUID/RANDOM_OBJECT_UUID.ext
```

Storage policies require an exact matching `campaign_images.storage_object_name`; path possession is never authorization. Active GMs may insert and delete represented objects. Completed GMs may delete a represented object only as the Storage-cleanup prerequisite to final campaign deletion; image metadata itself remains read-only until the campaign cascade. There is no object UPDATE policy, so rename and upsert are unavailable. Active Players may read only all-player images or selected images addressed to them. Completed or removed Players lose access, while the GM retains read-only completed access.

Selected visibility and recipients change through one atomic function. Gallery category is fixed at upload and constrained to `handout`, `npc`, `maps_plans`, or `other`; existing rows were backfilled to `handout`. Category grants no access and cannot be changed after insertion. Metadata cannot be deleted while the represented Storage object exists. Phase 4C1 creates `gm_only` metadata before upload, cleans failed uploads, verifies Storage absence before individual metadata deletion, and verifies every represented object is absent before active or completed campaign deletion. Missing objects are reconcilable; an unverified remaining object prevents relational deletion and leaves a safe retry path.

## Portrait lifecycle

### Creation

1. create the character row;
2. upload under the owner/character path;
3. update `portrait_url`;
4. attempt rollback if a later step fails.

### Replacement

1. retain the current portrait;
2. upload the replacement;
3. save the new path;
4. remove the old object after the row update;
5. keep best-effort cleanup if removal fails.

### Removal and character deletion

The database reference is removed or the character row is deleted, then Storage cleanup is attempted.

Known limitation:

- cleanup is best-effort;
- an orphan object may remain;
- no scheduled orphan cleanup exists.

## Historical verification evidence

Historical Phase 4D2 database verification recorded:

- seventeen synchronized repository/Production migration versions through Phase 4D2;
- RLS on all seventeen public tables, including all seven campaign-video tables and both Phase 4D2 tables;
- all five required foreign-key indexes valid;
- hardened table/function grants and restricted `handle_new_user()` execution;
- private `campaign-images` Storage;
- the recorded Campaign Foundation GM/Player/Outsider transaction test, with all test data rolled back.
- a Phase 4C1 test-project transaction covering selected/outsider/completed access and completed-GM Storage cleanup, with all temporary rows rolled back.
- deployed verification of all Phase 4D1 personal-history migrations; at Phase 4D1 close-out the scoped-clear and combined CoC-retention changes passed local reset, pgTAP, and concurrency verification and Production history was synchronized at 13/13;
- deployed verification of all four Phase 4D2 migrations, including schema/security checks and the passing Campaign Dice database integration test.

Security and lifecycle verification exposed three issues that were corrected through new migrations rather than editing applied migrations:

1. campaign `INSERT ... RETURNING` visibility for the creating GM;
2. campaign-character trigger access to protected rows.
3. completed-GM deletion of represented campaign-image objects before final campaign deletion.

## Data-contract rules

- common character data stays in ordinary columns;
- system-specific character data stays in `sheet_data`;
- each system schema is versioned;
- persisted VtM data passes through the VtM normalizer;
- unknown VtM top-level fields are preserved where possible;
- image bytes and Base64 do not belong in JSONB;
- campaign tables remain game-system neutral;
- applied migrations are immutable.

## Personal Campaign Notes — Phase 4G

`20261004112908_personal_campaign_notes.sql` adds:

- `game_sessions.session_number`: immutable positive integer, unique per campaign, deterministic backfill by `started_at, id`;
- immutable nullable `title`, trimmed/blank-to-null, maximum 120 characters;
- private `game_session_counters` (no application grants), atomically incremented before INSERT; deleted/ended/expired numbers are never reused;
- `start_named_game_session(uuid,text)`; existing `start_game_session(uuid)` stays compatible as an unnamed wrapper;
- `campaign_note_entries`: campaign/owner FKs, plain body (1–20,000 characters, nonblank), immutable campaign-name snapshot, server creation timestamp/saved timezone, nullable latest-edit pair and nullable session FK;
- same-campaign composite session FK with ON DELETE SET NULL for session ID only; campaign/Auth-owner deletion cascades Notes, membership removal does not;
- owner-only SELECT RLS/grant, no authenticated direct writes or anonymous access;
- authenticated `mutate_campaign_note(uuid,text,uuid,text,text)` for create/edit/delete, with authoritative identity/session/metadata and active-participant/ownership checks.

The campaign lock serializes writes with completion/removal; creation locks/revalidates the canonical session against expiry. Editing changes only body/latest edit metadata; a trigger protects immutable identity/creation fields and original session association, except FK cleanup. Removed/completed owners retain SELECT, with writes denied. The API never reads another owner's rows; whole journal loading internally batches beyond the PostgREST row cap, without UI pagination. Notes is NOT in `supabase_realtime`; existing session/Journal publications and cron expiry are unchanged. Types are regenerated, never manually maintained.

Historical session/Journal rows and IDs are preserved. Production release verifies counts/digests, numbering, constraints, grants/RLS and migration history without fixtures. Global Notes/removed-archive metadata handling is deferred in IDEA-008.

`20261004121513_index_personal_notes_campaign.sql` adds the full campaign FK index, including session-unlinked entries. It is a separate forward-only migration because the preceding migration was already applied locally; neither applied migration is rewritten.

## Deployed Developer diagnostics

The six PR #73 diagnostics migrations and PR #74 forward fix `20261014102003_handle_diagnostic_dispatch_null.sql` are applied in Production. They add `system_user_roles`, `game_room_diagnostic_runs`, `game_room_diagnostic_clients`, `game_room_diagnostic_chunks`, a private `game-room-diagnostics` bucket, service-only transactional dispatch/cleanup RPCs, four-field run-control Realtime, minute reconciliation and five-minute pg_cron → pg_net POST cleanup. [Exact migrations, grants, expiry and completed release evidence](DEVELOPER_DIAGNOSTICS.md#database-delta) are documented separately. TTL is 12 hours after server completion, not after Start/export; physical deletion is Storage-API-first with retryable registry claims. The verified Product Owner has the protected Developer role; bounded autonomous cleanup is configured. PR #74 preserves JSONB null/SQL NULL for no-run owner/state without exposing `owner_session_hash`; signatures/grants, roles, bucket and cleanup remain unchanged by that fix. One real GM-only ZIP recording succeeded. Existing campaign/character/Notes authorization is unchanged. Applied migrations are immutable and types are generated by CLI, never manually edited.

## Future schema areas

The Phase 4C1 image-only Campaign Gallery uses the existing campaign image tables and private Storage bucket. Its four fixed categories are metadata on `campaign_images`; no broad Handout, NPC, or Maps table was added. The narrow Game Session and Journal event envelope does not introduce richer session content, Chronicle records or a richer archive product. General document Handouts, structured NPCs or maps, richer Sessions, Chronicle records, and standalone provider-room mappings are not active roadmap schema areas.

Each future domain requires:

- reviewed product and security contract;
- new migration;
- generated type update;
- RLS;
- direct-ID and multi-user tests;
- documentation update.

## Verification checklist after database changes

```bash
npx supabase migration list --linked
npx supabase db push --linked --dry-run
npm run build
git diff --check
```

Also verify:

- intended actor access;
- denied cross-user access;
- direct URL behavior;
- Storage behavior;
- generated types;
- lifecycle cleanup;
- rollback or forward-fix strategy.
