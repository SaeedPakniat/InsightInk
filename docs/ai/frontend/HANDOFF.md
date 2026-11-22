# Frontend Handoff

- Current task: FE-NOTIF — In-App Notification UI + Realtime Integration.
- Starting checkpoint: `90adc25e13138d223ea46e2a1a16a3cccf2bb143`.
- FE-NOTIF implementation commit: `4b085a6c82aa9a5ddde9e534f80684f8570e4f88`.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- Backend contract redesigned: no.
- New frontend dependencies: none.

## User-visible additions

Protected route:

- `/notifications`

Authenticated shell:

- notification bell;
- backend-truth unread count;
- `99+` visible cap;
- exact accessible count;
- Notifications account-menu destination.

Page:

- paginated private notification list;
- localized readable copy;
- unread state with text + visual marker;
- load/empty/error/retry states;
- mark one read;
- mark all read;
- target navigation where backend payload supports one.

## REST integration

Consumed exactly:

- `GET /api/v1/notifications/`
- `GET /api/v1/notifications/unread-count/`
- `POST /api/v1/notifications/{id}/read/`
- `POST /api/v1/notifications/read-all/`

List pagination is backend cursor pagination at page size 30.

Unsafe requests use existing Django session + CSRF handling.

## Type/privacy contract

Supported types only:

- `message_received`
- `creator_followed`
- `comment_received`
- `idea_hidden`
- `idea_restored`

Actor remains bounded to `id/display_name`.

Frontend does not expect/display:

- actor email;
- message body;
- comment body;
- Idea body;
- moderator identity;
- arbitrary payload.

`creator_published` is not present.

## Safe navigation

- message -> existing conversation route;
- comment -> Idea detail;
- hidden Idea -> private Creator Studio editor;
- restored Idea -> public Idea detail;
- creator followed -> informational only.

No fabricated comment deep-link or actor Creator route is invented.

## Shared realtime socket

FE-NOTIF reuses the existing:

`/ws/messaging/`

No `/ws/notifications/` exists.

`notification.created`:

- invalidates notification list;
- invalidates unread count;
- never creates a fake local row.

`sync.required`:

- preserves FE-DM messaging invalidation;
- also invalidates notification REST state.

Existing messaging realtime tests remain passing.

## Logout/private cache

Existing shell logout removes all non-session React Query state.

FE-NOTIF tests explicitly prove notification list/count data is removed.

## Verification

Focused FE-NOTIF + socket/shell regression:

- 6 files / 44 tests PASS.
- TypeScript PASS.
- ESLint PASS.

Final checkpoint verification:

- 64 files / 273 tests PASS.
- build PASS — 207 modules.
- NotificationsPage 6.15 KB / 1.80 KB gzip.
- runtime audit 0 vulnerabilities.
- diff check PASS.
- no Vite chunk-size warning.


## Real two-session smoke

PASS using normal browser registration/session auth:

- Creator opens Notifications at zero unread;
- Reader sends Creator a message through FE-DM UI;
- Creator receives live notification without reload;
- bell increases;
- authoritative row appears;
- click marks read then navigates to conversation;
- Reader follows Creator;
- Creator receives live follow notification;
- Mark all returns count to zero;
- refresh preserves persisted notifications;
- reconnect recreates the shared socket and refetches list/count through `sync.required`;
- English LTR;
- Persian RTL;
- 390px no overflow;
- bell visible in compact header.

Disposable smoke accounts/data/services were removed.

## Explicitly not added

- Web Push;
- VAPID;
- FCM;
- service-worker push handler;
- permission prompts;
- OS notifications;
- Background Sync;
- `creator_published`;
- Save/Library realtime synchronization.

## Pending repository actions

- documentation checkpoint commit;
- normal push to `origin/master`;
- verify clean final repository;
- stop after FE-NOTIF.
