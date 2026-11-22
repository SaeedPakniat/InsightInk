# FE-NOTIF — In-App Notification UI + Realtime Integration

- TYPE: explicit frontend product scope after FE-DM.
- STARTING HEAD: `90adc25e13138d223ea46e2a1a16a3cccf2bb143`.
- BACKEND SOURCE OF TRUTH: committed notification + realtime backend at `90adc25`.
- STATUS: IMPLEMENTED and VERIFIED; pending checkpoint commit/push.
- BACKEND API REDESIGN: none.
- NEW NPM DEPENDENCIES: none.

## Goal

Add first-class recipient-private in-app notifications while preserving the backend architecture:

`PostgreSQL/REST = authoritative notification state`

`/ws/messaging/ = minimal live change signal`

FE-NOTIF reuses the existing account-level FE-DM socket. It does not create a second notification socket and does not reconstruct notification rows from WebSocket payloads.

## Route and shell entry point

Protected route:

- `/notifications`

Authenticated persistent shell:

- compact bell icon;
- authoritative REST unread count;
- no badge when count is zero;
- visible count capped at `99+`;
- exact unread count retained in the accessible label;
- account menu also links to Notifications.

Anonymous users do not see the bell.

The direct header language switch remains in its accepted location.

## REST contract consumed

### Notification list

`GET /api/v1/notifications/`

- cursor pagination;
- backend page size 30;
- frontend extracts backend cursor values;
- loaded pages deduplicate by authoritative Notification ID.

### Unread count

`GET /api/v1/notifications/unread-count/`

Response:

`{ "unread_count": <integer> }`

The bell never maintains an independent local count detached from backend state.

### Mark one read

`POST /api/v1/notifications/{notification_id}/read/`

Behavior:

1. user intentionally activates an unread row;
2. REST read mutation succeeds;
3. simple local list/count cache update is applied;
4. authoritative list/count queries are invalidated/refetched;
5. target navigation occurs only after successful read mutation.

A failed read does not navigate silently.

### Mark all read

`POST /api/v1/notifications/read-all/`

After success:

- loaded notification rows become read;
- unread-count cache becomes zero;
- list and count are invalidated/refetched.

Mark-all is shown only while unread count is greater than zero.

All unsafe requests use the existing session + CSRF API client.

## Bounded TypeScript contract

Frontend notification types exactly match the accepted backend set:

- `message_received`
- `creator_followed`
- `comment_received`
- `idea_hidden`
- `idea_restored`

No `creator_published` type exists in the frontend union.

Actor:

- nullable;
- `id`;
- `display_name`.

Targets:

`message_received`

- `message_id`
- `conversation_id`

`creator_followed`

- `creator_id`

`comment_received`

- `comment_id`
- `idea_id`

`idea_hidden` / `idea_restored`

- `idea_id`
- `title`

No frontend type expects:

- email;
- comment body/preview;
- message body/preview;
- Idea body;
- moderator identity;
- arbitrary metadata.

Target may be null if the referenced object no longer exists.

## Notification rendering and safe destinations

### message_received

Localized form:

- English: `Sara sent you a message.`
- Persian equivalent.

Safe target:

- `/messages/{conversation_id}`

### creator_followed

Localized form:

- `Ali followed you.`

The bounded `creator_id` describes the recipient's Creator profile, not the actor.

Therefore FE-NOTIF deliberately does not fabricate a navigation target.

An unread informational row can still be activated to mark it read.

### comment_received

Localized form:

- `Sara commented on your Idea.`

Safe target:

- `/ideas/{idea_id}`

No comment body is rendered and no unsupported comment deep-link is invented.

### idea_hidden

Localized moderation text includes only the backend-provided Idea title.

Safe target:

- `/studio/ideas/{idea_id}/edit`

This uses the existing private Creator Studio route and avoids sending the owner to a public hidden-Idea 404.

No moderator identity is rendered.

### idea_restored

Localized moderation text includes only the backend-provided Idea title.

Safe target:

- `/ideas/{idea_id}`

If the backend target is null because the referenced object disappeared, the notification remains safely informational and uses generic Idea wording.

## Page behavior

The dedicated notification page provides:

- loading state;
- empty state;
- retryable list error;
- unread-count refresh error;
- mark-one error + retry;
- mark-all error;
- cursor `Load more`;
- semantic ordered list;
- created timestamp;
- explicit textual `Unread` label;
- read/unread visual state;
- safe target handling.

Unread status is not conveyed by color alone.

Actor display names and Idea titles use content-direction isolation via `bdi dir="auto"`.

## Realtime integration

Existing socket:

`/ws/messaging/`

No second WebSocket was created.

Existing FE-DM events remain:

- `conversation.created`
- `message.created`
- `messages.read`
- `sync.required`

Added frontend handling for:

`notification.created`

The minimal event is used only to invalidate:

- notification list;
- unread notification count.

The frontend does not synthesize a notification row from:

- `notification_id`;
- `notification_type`.

### Reconnect / sync.required

Existing FE-DM reconnect/backoff lifecycle is unchanged.

On `sync.required`, the shared socket provider now invalidates:

- messaging REST query namespace;
- notifications REST query namespace.

No replay log, durable event queue or manual reconstruction was added.

A real backend restart confirmed:

- existing socket closed;
- exactly one new `ws://127.0.0.1:5173/ws/messaging/` connection was created;
- authoritative REST GET occurred for `/api/v1/notifications/`;
- authoritative REST GET occurred for `/api/v1/notifications/unread-count/`.

## Auth / private-cache behavior

The accepted logout flow removes all non-session React Query data before exposing the public shell.

FE-NOTIF tests explicitly seed:

- notification list cache;
- unread-count cache;

and verify both disappear on logout.

The account-level socket remains owned by the existing FE-DM provider and closes/stops reconnecting when session/user state disappears.

## Localization / responsive behavior

Complete English and Persian notification copy is included.

Verified:

- English LTR;
- Persian RTL;
- actor/title content direction;
- desktop shell;
- 390px compact/PWA-style layout;
- bell remains visible;
- sticky header remains intact;
- no horizontal overflow.

The first Persian screenshot was intentionally captured during the existing language-morph transition and looked duplicated. A settled re-capture at true 390×844 confirmed:

- `innerWidth = 390`;
- `scrollWidth = 390`;
- no morph overlay;
- bell visible;
- header height 69px;
- clean final RTL layout.

## Automated coverage

Focused FE-NOTIF verification:

- TypeScript PASS.
- ESLint PASS.
- 6 files / 44 focused tests PASS.

Coverage includes:

1. authenticated bell visibility;
2. unread-count rendering;
3. zero-unread behavior;
4. `99+` visible cap;
5. list rendering;
6. empty state;
7. loading/error/retry;
8. cursor pagination + deduplication;
9. `message_received`;
10. `creator_followed`;
11. `comment_received` without comment body;
12. `idea_hidden` without moderator identity;
13. `idea_restored`;
14. click unread -> mark-one-read;
15. mark-all-read;
16. shared badge refresh after mutations;
17. `notification.created` list/count invalidation;
18. `sync.required` notification + messaging invalidation;
19. socket event does not synthesize/duplicate a row;
20. logout/private-cache cleanup;
21. English LTR;
22. Persian RTL;
23. mobile-safe shell/page behavior through CSS + browser smoke;
24. FE-DM realtime event/regression coverage remains passing.

Full-suite candidate before final checkpoint:

- 64 files / 273 tests PASS.
- production build PASS — 207 modules.
- NotificationsPage lazy chunk — 6.15 KB / 1.80 KB gzip.
- CSS — 149.68 KB / 18.32 KB gzip.
- main entry — 325.05 KB / 97.51 KB gzip.
- no >500 KB Vite chunk warning.
- runtime npm audit — 0 vulnerabilities.
- `git diff --check` PASS.

A final exact gate is run again immediately before checkpointing.

## Real two-session browser smoke

Environment:

- live repository backend at `90adc25`;
- live FE-NOTIF Vite frontend;
- PostgreSQL;
- temporary Redis 8 container;
- two isolated Chromium 157 profiles;
- normal public registration endpoint/session cookies.

No synthetic WebSocket auth token or manually minted Django session was used.

### Flow PASS

1. Reader and Creator registered through the real auth endpoint.
2. Creator created a normal CreatorProfile.
3. Creator opened `/notifications`; bell showed zero unread.
4. Reader used the existing Creator-profile **Message Creator** UI.
5. Reader sent `FE-NOTIF live message` through FE-DM REST flow.
6. Creator received `notification.created` without reload.
7. Bell became 1 unread.
8. Authoritative REST row appeared: `FE NOTIF Reader sent you a message.`
9. Creator clicked the unread notification.
10. Mark-one-read completed before navigation.
11. Bell returned to zero.
12. Navigation reached the real `/messages/{conversation_id}` target.
13. Reader followed Creator through the existing **Follow** UI.
14. Creator received a second live `creator_followed` notification without reload.
15. Bell became 1 unread.
16. `Mark all as read` returned count to zero.
17. Refresh preserved both notification rows and read state.
18. 390px English LTR notification page passed with no horizontal overflow.
19. 390px Persian RTL notification page passed with no horizontal overflow and bell visible.

Persisted database evidence before cleanup:

- one `message_received` notification;
- one `creator_followed` notification;
- both belonged only to Creator recipient;
- both had `read_at`;
- message target pointed to the real Message row;
- follow target pointed to the CreatorProfile;
- Reader→Creator message row existed;
- CreatorFollow row existed.

Reconnect smoke PASS:

- original account socket closed;
- one new `/ws/messaging/` socket was created;
- notification-list REST refetch count: 1;
- unread-count REST refetch count: 1.

All disposable users, sessions/data references, browser profiles, screenshots/scripts, Redis container and dev processes were cleaned afterward.

## Explicit exclusions

FE-NOTIF does not add:

- Web Push;
- Push API;
- VAPID;
- Firebase Cloud Messaging;
- service-worker push handlers;
- OS/browser notification permission prompts;
- Background Sync;
- a second notification WebSocket;
- `creator_published`;
- Save/Library realtime synchronization.

## Remaining limitations

- No OS-level notifications while the PWA is closed; this task is intentionally in-app only.
- `creator_followed` is informational because the accepted target does not identify the actor's Creator profile.
- Notification target can become null if the related object is deleted; UI remains informational in that case.
- Physical Android/iOS notification-page validation is not claimed; real Chromium compact 390px coverage passed.
