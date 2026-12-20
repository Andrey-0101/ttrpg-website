# Roadmap

## Product strategy

Build a useful private tool for a small group first, refine real play workflows, then complete site-wide technical refinement and visual identity before public readiness. New game systems should reuse the proven platform boundaries without adding unrelated platform capabilities by default.

New ideas are captured in [`IDEAS_BACKLOG.md`](IDEAS_BACKLOG.md). Backlog items are not commitments and enter this roadmap only after explicit review and acceptance.

## Current status

Completed foundation:

- Milestone 1 — Architecture Baseline;
- Milestone 2 — Character Friend Alpha;
- Milestone 3 — Campaign Foundation;
- Phase 4A — VtM Personal Dice & Personal Persistence;
- Phase 4B — Campaign Video Rooms Integration and the responsive Campaign Game Room;
- Phase 4C1 — image-only Campaign Gallery;
- Phase 4C2 — Game Room Image Presentation;
- Phase 4D1 — CoC 7e Dice Roller, including contextual Back navigation, roller-scoped history, and live CoC Target bands;
- Phase 4D2 — Game Sessions, session-scoped Journal, and system-aware Campaign Dice in the Game Room;
- Phase 4E — Fair Turn Order Dice;
- Phase 4F1 — CoC 7e Character Sheets (closed / deployed / accepted);
- Phase 4F2 — Game Room Character Integration (closed / deployed / accepted);
- Phase 4G — Personal Campaign Notes (closed / deployed / accepted; manual Production acceptance passed).

Current product implementation stage:

Phase 4 is complete. The next planned stage is Phase 5A — Campaign & Game Room UX/UI Refinement (PLANNED / NOT STARTED). No Phase 5 implementation is in progress.

Pre-Phase-5 Add-on — GM Computer Audio Sharing: COMPLETE / DEPLOYED / ACCEPTED. The Product Owner has accepted this add-on.

Separately approved Developer Diagnostics add-on: COMPLETE / DEPLOYED / ACCEPTED. PR #73 and PR #74 are merged and deployed; Production migrations, the verified Product Owner role grant, private Storage and five-minute pg_cron/pg_net/Vault/protected POST cleanup are complete. TTL is 12 hours after server completion. One real GM-only recording produced structured data and an inspected ZIP with successful Stop/export and no reported collection errors. The Product Owner has accepted both add-ons. This is not a Phase 5 milestone and does not block Phase 5A planning. See [Developer diagnostics and release evidence](../architecture/DEVELOPER_DIAGNOSTICS.md).

Current Production facts:

- campaign video is implemented only inside `/{locale}/campaigns/{campaignId}/game-room`;
- LiveKit is accepted for that campaign implementation;
- supported capacity is one GM plus up to six Players;
- the earlier campaign-video group acceptance passed with one GM and four Players;
- that historical test collected no quantitative network telemetry; later diagnostics does not retroactively supply it;
- the generic Call of Cthulhu 7e campaign shell, personal Dice Roller, and two-page character sheet are deployed and accepted;
- Delta Green is a catalogue entry only;
- game-system hubs are not implemented;
- Phase 4C2 is implemented and accepted in Production; Phase 4D1, its focused UX follow-up, and all three personal-history migrations are deployed.
- Phase 4D2 and its focused Game Room navigation polish are deployed and passed multi-user and final UI-polish Production acceptance.

Character-access maintenance after Phase 4 removes the three-state visibility model: sheets are owner-private, and an eligible active assignment grants only the exact campaign GM read-only sheet/portrait access. Linking needs no sharing setting; other Players are denied. Maintenance status: CLOSED / DEPLOYED / ACCEPTED; manual Production acceptance passed successfully. Phase 4 remains CLOSED / DEPLOYED / ACCEPTED; Phase 5A remains PLANNED / NOT STARTED.

Standalone Video Rooms are not part of the active roadmap. They remain an uncommitted idea in [`IDEAS_BACKLOG.md`](IDEAS_BACKLOG.md). ADR-009 selects LiveKit only for the accepted campaign Game Room and does not automatically select a provider or product model for any future standalone product.

> **Vampire edition note:** The current implementation targets Vampire: The Masquerade 5th Edition (V5). White Wolf announced Vampire: The Masquerade 6th Edition (V6) in July 2026; V6 is currently in alpha development, introduces materially different mechanics, and has no announced release date. Depending on V6 development and release timing relative to this project, V5 support may be migrated to or replaced by V6 before public release.

This is a planning dependency, not a migration decision. Until a separate decision is accepted, current V5 behavior, data, routes, and terminology remain authoritative.

Official references: [White Wolf/Paradox announcement](https://www.paradoxinteractive.com/media/press-releases/press-release/new-blood-eternal-legacy-white-wolf-unveils-vampire-the-masquerade-6th-edition) and [V6 FAQ](https://www.paradoxinteractive.com/games/world-of-darkness/news/vtm-sixth-edition-faq).

---

## Milestone 1 — Architecture Baseline

**Status: Complete**

Delivered the project architecture, database/RLS/Storage documentation, localization and character-sheet specifications, security and design contracts, ADR set, repository documentation, and handoff sequence.

## Milestone 2 — Character Friend Alpha

**Status: Complete**

Delivered the usable VtM V5 character workflow, explicit save and lifecycle controls, private portraits, responsive sheets, and verified friend-alpha behavior. Post-Phase-4 maintenance replaces its former visibility model with owner-private sheets and assignment-derived GM read-only access.

Deferred items such as print/PDF, portrait crop controls, public character sharing, and final decorative design remain outside this completed milestone.

## Milestone 3 — Campaign Foundation

**Status: Complete**

Delivered the campaign authorization boundary: one immutable GM, up to six Players, invitations, membership lifecycle, character assignment, campaign lifecycle, RLS, Storage policies, and multi-user security verification. Current assignment-derived sheet/portrait reading is restricted to the exact eligible campaign GM; other Players receive no access to another owner's sheet.

The generic campaign shell supports V5 and CoC 7e. System-specific capabilities remain independently gated.

---

## Phase 4 — Core Play & Campaign Tools

**Status: CLOSED / DEPLOYED / ACCEPTED**

### Phase 4A — VtM Personal Dice & Personal Persistence

**Status: Complete**

Delivered:

- deterministic VtM V5 evaluation separated from random generation;
- public VtM and Custom Dice Pool rollers;
- EN/RU and responsive interfaces;
- up to five saved Custom Dice Pool presets for registered users;
- private personal history with optional Roll Labels, retaining six rows per roller-page scope and showing the current result plus up to five previous results;
- non-persistent guest rolls.

Personal history is owner-scoped, best-effort, and non-authoritative. It is not campaign evidence and must not be reused as the campaign dice execution path.

### Phase 4B — Campaign Video Rooms Integration

**Status: Complete / accepted in Production**

Delivered campaign-authorized LiveKit video through the dedicated localized Campaign Game Room.

The implementation:

- authorizes active campaign access before issuing a short-lived room-bound token;
- supports one GM plus up to six Players in stable slots;
- provides explicit Join/Leave, local camera and microphone controls, participant media, sound unlock, reconnect handling, cleanup, and safe localized failures;
- keeps provider secrets and application identifiers out of the client-facing authorization contract;
- prevents completed campaigns and unauthorized users from obtaining new join credentials.

Recording, transcription, screen sharing, standalone rooms, and remote moderation are not delivered or committed by this phase. The accepted human test involved one GM and four Players; no quantitative network telemetry was collected.

### Phase 4C1 — Campaign Gallery (image library)

**Status: Complete**

#### Goal

Provide a private image-only Campaign Gallery for the existing campaign authorization domain.

#### Scope

- localized campaign-scoped route at `/{locale}/campaigns/{campaignId}/gallery`, with the former `/handouts` route redirecting to it;
- four fixed image-only sections: Handouts, NPC, Maps & Plans, and Other;
- GM-managed multi-image sequential upload, compact full-image thumbnails, enlarged viewing, per-card visibility controls, and removal;
- RLS-filtered Player listing and viewing without recipient/access metadata;
- the existing private `campaign-images` Storage bucket and campaign image metadata/recipient model;
- current campaign membership, lifecycle, RLS, Storage, and visibility boundaries;
- EN/RU, responsive, accessible loading, empty, success, and failure states;
- metadata-first/Storage-second upload with failure cleanup;
- Storage-first individual and campaign deletion with absence verification;
- completed GM read-only access and completed Player image denial.

This is an image-only Gallery, not a broad Handouts, NPC, or Maps system. NPC means NPC images only; Maps & Plans means map/plan images only. It does not add documents, annotations, structured maps, clues, NPC records, sessions, Chronicle records, screen sharing, or presentation controls.

#### Exit criteria

Delivered: authorized users see only images allowed by the accepted campaign visibility model, the active GM can safely manage the library, completed campaigns preserve the required read-only boundary, and removed Players and Outsiders are denied. Game Room presentation was delivered separately in Phase 4C2.

### Phase 4C2 — Game Room Image Presentation

**Status: Complete / accepted in Production**

#### Goal

Let the GM present an image from the Campaign Gallery in the shared Game Room Display.

#### Scope

- the original Phase 4C2 tool composition for GM and Players, subsequently replaced by the accepted `Journal | Gallery | Dice | Characters | Notes` row;
- browsing the four existing Campaign Gallery sections with established ordering and private signed delivery; presentation controls remain GM-only;
- local GM image viewing before presentation, without Gallery management controls;
- explicit GM Share / Stop Share behavior that temporarily presents one image to LiveKit-connected campaign participants;
- synchronized Expand / Collapse presentation controls and safe ephemeral in-room state;
- the original empty Player Display when no image was shared, superseded by default Journal in Phase 4D2;
- EN/RU, responsive, reconnect, and safe failure behavior.

No annotations, drawing tools, screen sharing, general Handouts system, presentation persistence/history, or campaign wallpaper are included.

### Phase 4D1 — CoC 7e Dice Roller

**Status: Deployed / verified with known minor issue**

Deployed in Production:

- shared strict dice-validation primitives and unbiased `crypto.getRandomValues` integer generation with rejection sampling;
- deterministic and generated CoC 7e percentile rolls with an optional target, one base tens die, and up to three bonus or penalty dice;
- deterministic and generated CoC Other Dice for D2, D3, D4, D6, D8, D10, D20, and D100, with quantity and modifier bounds;
- a responsive two-panel EN/RU personal roller at `/{locale}/games/call-of-cthulhu/tools/dice` and Dice Rollers catalogue integration;
- local guest results and best-effort owner-private persistence for authenticated users through the shared personal-history surface;
- an extensible personal-history envelope whose database constraints accept syntactically valid future kinds and positive schema versions while the application registry remains authoritative for supported contracts.

Phase 4D1 personal rollers support an optional Roll Label as the first settings control, with labels or a localized no-label fallback displayed in history. The CoC panels keep separate labels and one combined chronological history intended to show at most five previous rolls total; persistence retains six CoC rows total across both kinds. Validated contextual Back destinations, scoped Clear History, and the live six-band CoC Target guide remain unchanged. Phase 4D1 does not create campaign-authoritative history, campaign dice, Game Room integration, or Realtime dice delivery.

Known minor issue: CoC personal roll history currently displays four previous rolls plus the current roll instead of the intended five previous rolls plus the current roll. This issue is deferred for a later maintenance follow-up.

### Phase 4D2 — Game Room Dice Integration

**Status: Complete / deployed / accepted in Production**

The first bounded delivery establishes the non-dice lifecycle boundary:

- the campaign Game Room exists independently of LiveKit and never joins video on entry;
- the GM alone starts, ends, and renews one persistent active Game Session per campaign;
- a 30-minute Game Room presence renewal and approximately 60-minute database deadline are independent of camera, microphone, video Join/Leave, and refresh;
- autonomous database scheduling closes abandoned sessions, while campaign completion closes the active session immediately;
- Phase 4D2 used the four-position tool order `Journal | Gallery | Dice | Character`; later Phase 4F2/4G delivered the current `Journal | Gallery | Dice | Characters | Notes` navigation. Journal reads only the exact active session's persisted event scope;
- the Journal event table exposes no client write grant; Campaign Dice uses a server-authoritative writer bound to the exact active session rather than personal history.

The system-aware Campaign Dice surface is implemented in the Game Room:

- VtM campaigns use the implemented VtM roller and VtM rules;
- CoC campaigns use the Phase 4D1 CoC roller and CoC rules;
- the shared platform derives the campaign system and does not expose an incompatible roller;
- without an active Game Session, a roll is returned only to its initiator and is not persisted;
- with an active Game Session, the exact server-resolved session is revalidated under lock and the public roll is persisted to its Journal;
- Journal Realtime uses Supabase independently of LiveKit. LiveKit remains limited to video and the existing Gallery image-presentation transport.

Personal roll history remains separate and non-authoritative.
Archive UI, hidden rolls, richer session records, and other visibility modes remain deferred.

The accepted Phase 4D2 navigation used one stable four-position tool row, with Journal as the default Display view and no Journal back arrow. The current Game Room, after Phase 4F2/4G, uses `Journal | Gallery | Dice | Characters | Notes` and still opens without joining LiveKit or starting a Game Session. The in-room Gallery for both roles opens directly in Handouts and keeps its internal back arrow; since [PR #90](https://github.com/Andrey-0101/ttrpg-website/pull/90), Players can browse their authorized images in either Gallery without folders or GM controls. CoC Dice opens directly in Percentile with the internal `← | Percentile | Other Dice` submenu; VtM Dice opens directly without a submenu. These navigation changes do not alter dice mechanics, Journal persistence, Realtime, Gallery sharing, or LiveKit transport.

Journal and Game Session state propagate through Supabase Realtime, with lightweight polling retained only for fallback reconciliation. Journal entries append at the bottom, older entries remain above, the list auto-scrolls to the newest entry, and the GM Start/End control remains fixed while the event list scrolls.

Phase 4D2 passed automated verification, multi-user Production acceptance, and the focused final UI-polish re-test. It is closed.

### Phase 4E — Fair Turn Order Dice

**Status: Complete / deployed / accepted in Production**

Deliver the standalone, system-neutral Fair Turn Order Dice utility at `/{locale}/dice-rollers/go-first` and expose it through the public Dice Rollers hub. The site tool implements the published Go First Dice mathematical model without presenting itself as the original project or an official digital product.

- uses Paul Meyer's fixed permutation-fair five-d60 configuration discovered in 2023;
- supports two through five players with optional localized player names and one complete descending turn order;
- reuses the shared unbiased secure browser RNG and performs no runtime table generation;
- has no account state, history, presets, persistence, Campaign Dice, Game Room, Realtime, or API boundary;
- includes exact deterministic tests for the five fixed face tables and every permutation of every two-to-five-die subset.

The focused Production checklist passed. Phase 4E is closed.

### Phase 4F1 — CoC 7e Character Sheets

**Status: CLOSED / DEPLOYED / ACCEPTED**

Delivered a versioned CoC 7e `sheet_data` schema, safe normalization and validation, two responsive sheet pages, derived thresholds and characteristics-based formulas, the complete fixed skill catalogue and specialty slots, combat rows, Story/Backstory/Gear/Wealth, EN/RU presentation, portraits, drafts, summary cards, and the existing create/view/edit/save/delete workflow.

The implementation reuses `public.characters`, JSONB, portrait Storage, owner CRUD, campaign-compatible linking, RLS, and the existing read-only renderer. Phase 4F1 itself added no database migration or parallel character persistence. Later character-access maintenance removes visibility and restricts assignment-derived sheet/portrait reading to the exact campaign GM. CoC rules remain in the CoC system module, while the shared portrait UI preserves existing VtM behavior.

The sheet follows the functional hierarchy of the supplied two-page reference without copying official trade dress: Page 1 uses the approved upper-left portrait, identity, Characteristics, derived/status, three-column Skills, and Combat composition; Page 2 contains Story, the approved Backstory fields, Gear & Possessions, and string-based Wealth. The required Chaosium Fan Material Policy notice is shown beneath the CoC sheet.

### Phase 4F2 — Game Room Character Integration

**Status: CLOSED / DEPLOYED / ACCEPTED**

The Characters tool lists current players in the existing player-slot order, excluding GM. Each player has at most one active campaign character. Owners open the existing editable VtM/CoC CharacterEditor inside Display; GM opens linked player sheets read-only through existing RLS. Other players' rows and empty rows are not interactive. Reopening uses ordinary fresh requests, with no character Realtime or polling.

Forward migration `20261002160849_game_room_character_invariants.sql` adds one-active-character-per-player enforcement, prohibits GM assignment, prevents deleting actively linked characters, and blocks explicit or indirect unlink while the canonical Game Session is active. Campaign completion closes the session before assignments. Unlinked, incompatible, inaccessible and wrong-owner assignments remain unavailable. Current maintenance removes visibility eligibility without weakening these invariants and uses a compatible authorization migration, exact new app activation, then contract cleanup.

The user accepted Phase 4F2 in Production, including the focused embedded CoC layout correction. The normal Character page and the accepted CoC Story page are unchanged.

### Phase 4G — Personal Campaign Notes

**Status: CLOSED / DEPLOYED / ACCEPTED**

Manual Production acceptance passed successfully and was confirmed by the user. Phase 4G is closed.

Delivered scope:

- completely private owner-only entries for every GM and Player; no shared Notes or special GM area;
- continuous oldest-first plain-text journal, inline explicit create/edit/delete, no rich text, autosave, drafts, or unsaved-navigation warning;
- active current participants can mutate their own entries; completed campaigns are a personal read-only archive;
- removed owners retain a DB-readable, read-only archive, without a new removed-player navigation entry point;
- shared component in Campaign Overview's Gallery/Notes actions and Game Room's `Journal | Gallery | Dice | Characters | Notes` row;
- body / saved-timezone creation-date / linked Game Session search; no Realtime or UI pagination;
- immutable campaign-name snapshot, server creation timestamp/timezone, original session link, and latest edit timestamp/timezone;
- immutable sequential Game Session number and optional title, deterministic historical backfill, compatible legacy Start RPC, compact GM Start/Cancel name prompt.

This phase extends only the existing canonical Game Session metadata. It does not add a richer Sessions product, Chronicle records, NPCs, Handouts, clues, maps, wikis, or general campaign-content modules. Global Personal Notes remains deferred as IDEA-008. Phase 5 has not started.

### Phase 4 exit result

Phase 4 is complete, deployed, and accepted. The private group can use system-aware dice and linked characters, campaign images and presentation, campaign video, and owner-private Personal Campaign Notes through one coherent Campaign Game Room. Phase 4G passed manual Production acceptance. The separately approved pre-Phase-5 GM Computer Audio Sharing add-on is described below; the next planned roadmap stage remains Phase 5A, which has not started.

### Pre-Phase-5 Add-on — GM Computer Audio Sharing

**Status: COMPLETE / DEPLOYED / ACCEPTED**

- GM-only, explicit computer/system audio capture into the existing campaign LiveKit room as a separate `ScreenShareAudio` track; microphone and camera remain independent.
- Initial GM capture scope: Windows 11 with current stable Chrome/Edge. Prefer a desktop application's Window and enable the native audio toggle; Entire screen + system audio remains fallback. Players receive ordinary LiveKit audio; their OS need not be Windows 11.
- Capture requests `windowAudio: "window"`, `systemAudio: "include"` and `selfBrowserSurface: "exclude"`. The native picker remains authoritative; window/application isolation is intended, not guaranteed by the website. Do not select the Game Room browser window. System capture may include other apps/notifications.
- Actual video-track `displaySurface` drives validation before video stops: usable Window audio does not require `restrictOwnAudio`; Monitor/system audio must confirm `getSettings().restrictOwnAudio === true` before and after video stop. Browser tabs, unknown/unreadable surfaces and invalid capture fail safely. Stop display video before publication; if audio ends with it, abort. No screen video or hidden continuing capture video.
- Transient 128/192 kbps target profiles, default 192, stereo intent, DTX/RED disabled, computer-audio speech processing disabled. No new persistence, database changes, provider, mixing/resampling or external integration.
- The Product Owner confirmed completion of GM Computer Audio Sharing.

---

## Phase 5 — UI Technical Refinement

### Phase 5A — Campaign & Game Room UX/UI Refinement

**Status: PLANNED / NOT STARTED**

Refine the existing Campaign and Game Room experience without adding new product capabilities:

- layout, navigation, information hierarchy, responsive behavior, accessibility, usability, and consistent states;
- campaign overview and live-room transitions;
- clearer presentation of the already implemented participant, character, image, dice and Notes areas;
- placeholders for unavailable capabilities remain visibly disabled and must not expose fake behavior, controls, or routes.

### Phase 5B — Site-wide UI Technical Refinement

**Status: PLANNED / NOT STARTED**

Perform site-wide technical consistency work after the core play workflow is complete:

- shared component and interaction consistency;
- responsive behavior and accessibility;
- loading, empty, failure, retry, and disabled states;
- navigation and information hierarchy;
- maintainable design tokens and primitives;
- removal of demonstrated UI duplication or inconsistency.

Phases 5A and 5B add no new product features and do not decide final visual identity.

## Phase 6 — Visual Identity

**Status: Planned**

Define and apply the platform's visual identity after Phases 5A and 5B. The exact themes, fonts, palette, imagery, decorative language, and system-specific presentation are intentionally undecided until the technical UI baseline is stable.

## Phase 7 — Delta Green System Implementation

**Status: Planned**

Bring Delta Green to parity with the platform capabilities that exist when this phase begins. This is a system implementation phase only: schema, characters, dice, terminology, content, theme hooks, and compatible campaign/Game Room integration. It must not introduce unrelated platform capabilities or special Delta Green-only campaign tools.

## Phase 8 — Game System Hubs

**Status: Planned**

Implement system hubs in this order:

1. Phase 8A — Call of Cthulhu 7e;
2. Phase 8B — Delta Green;
3. Phase 8C — Vampire: The Masquerade.

Each hub organizes already implemented system information and links to existing tools. Hubs do not add new mechanics or platform capabilities. Long-form content should use reviewed Markdown/MDX or another suitable content model rather than large localization JSON blocks.

## Phase 9 — Public Readiness

**Status: Planned**

Prepare the proven private product for users outside the invited group. This remains a high-level release gate covering security, privacy, legal/operational ownership, abuse controls, monitoring, recovery, accessibility, performance, browser support, account lifecycle, and public-beta operations.

Existing detailed security and public-readiness references remain useful implementation checklists. Their presence does not mean every listed mechanism or product detail is newly committed before its relevant review.

---

## Админка сайта

**Deferred / Not started**

The proposed first module is **Новости и рассылки** (News and mailings).
The owner would prepare, preview and test bilingual messages before choosing
whether to publish, send or do both. Scope and the cloud dispatch mechanism
remain open for review in [IDEA-009](IDEAS_BACKLOG.md#idea-009--news-and-mailings).
The [GitHub Actions workflow](NEWS.md#owner-workflow) is available today.

## Uncommitted possibilities

The following are not active roadmap commitments unless explicitly accepted later:

- standalone Video Rooms;
- general Handouts, NPC, Sessions, Chronicle, clue, map, wiki, or campaign-discovery systems;
- recording, transcription, screen sharing, streaming, remote moderation, or breakout rooms;
- print/PDF, independent sheet language, public character pages, chat, relationship maps, calendars, music, combat tracking, advanced dice macros, and AI-assisted character generation.

See [`IDEAS_BACKLOG.md`](IDEAS_BACKLOG.md) for reviewed and unreviewed ideas.
