# Frontend State

- Task: FE-NOTIF — In-App Notification UI + Realtime Integration.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- Starting repository checkpoint: `90adc25e13138d223ea46e2a1a16a3cccf2bb143`.
- FE-NOTIF implementation checkpoint: `4b085a6c82aa9a5ddde9e534f80684f8570e4f88`.
- Branch: `master`; starting HEAD matched `origin/master`.
- Backend notification source of truth: committed backend at `90adc25`.
- New npm dependencies: none.
- Backend implementation files changed by FE-NOTIF: none.

## Delivered

Protected route:

- `/notifications`

Authenticated shell:

- notification bell;
- authoritative unread REST count;
- no zero badge;
- `99+` visible cap;
- exact accessible count;
- Notifications account-menu link.

Notification page:

- five accepted backend types only;
- localized human-readable rows;
- cursor pagination;
- ID deduplication;
- explicit unread label;
- loading/empty/error/retry states;
- mark one read;
- mark all read;
- safe target navigation;
- Persian RTL / English LTR.

Safe targets:

- `message_received` -> `/messages/{conversation_id}`;
- `comment_received` -> `/ideas/{idea_id}`;
- `idea_hidden` -> private `/studio/ideas/{idea_id}/edit`;
- `idea_restored` -> `/ideas/{idea_id}`;
- `creator_followed` -> informational only.

No comment/message preview, Idea body or moderator identity is expected/rendered.

## Realtime

FE-NOTIF reuses the existing FE-DM account-level socket:

`/ws/messaging/`

No second socket exists.

`notification.created` invalidates:

- notification list;
- unread count.

It does not construct a fake row from the minimal WebSocket event.

`sync.required` now invalidates both:

- messaging queries;
- notification queries.

Existing FE-DM event behavior remains intact.

## Auth/privacy

Notifications are private React Query state.

Existing logout cleanup removes notification list and unread-count caches before the public shell is shown.

Tests explicitly verify this.

No auth token/JWT was introduced.

## Verification

Focused:

- TypeScript PASS.
- ESLint PASS.
- 6 files / 44 tests PASS.

Final checkpoint gate:

- Vitest PASS — 64 files / 273 tests.
- production build PASS — 207 modules.
- NotificationsPage chunk ~6.15 KB / 1.80 KB gzip.
- CSS ~149.68 KB / 18.32 KB gzip.
- main entry ~325.05 KB / 97.51 KB gzip.
- no Vite >500 KB chunk warning.
- runtime audit: 0 vulnerabilities.
- diff check PASS.


## Real browser evidence

Two isolated Chromium sessions against live backend + PostgreSQL + Redis PASS:

- normal browser registration/session auth;
- Creator notification page starts at zero;
- Reader sends Creator message;
- Creator bell/list update live without reload;
- message notification mark-one read then navigates to real conversation;
- Reader follows Creator;
- Creator receives live follower notification;
- mark-all returns count to zero;
- refresh preserves rows/read state;
- 390px English LTR no overflow;
- 390px Persian RTL no overflow;
- bell remains visible in compact header.

Reconnect PASS:

- socket closed;
- one new `/ws/messaging/` socket created;
- `sync.required` produced GET refetches for notification list and unread count.

All smoke data/services were removed.

## Explicit exclusions

Not implemented by design:

- Web Push / Push API / VAPID / FCM;
- browser/OS notification permission;
- Background Sync;
- `creator_published`;
- Save/Library realtime sync.

## Next

1. Record/push the FE-NOTIF documentation checkpoint.
2. Stop after FE-NOTIF as requested.
