# Frontend State

- Task: FE-SYNC-001 — Realtime Save/Library Cross-Device Integration.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- Starting repository checkpoint: `3fe45db3b751c8799cfa9d471f412eef4bcf2990`.
- FE-SYNC-001 implementation checkpoint: `94261d397a34e3c08a04bbf1196d821a433bbcc9`.
- Branch: `master`; starting HEAD matched `origin/master`.
- Backend SYNC-001 source of truth: committed backend at `3fe45db`.
- New npm dependencies: none.
- Backend production files changed by frontend task: none.

## Delivered

Existing account-level realtime provider now recognizes:

~~~json
{"type":"library.save.changed","idea_id":123,"saved":true}
~~~

and the corresponding `saved=false` form.

No new socket exists. Existing route remains:

`/ws/messaging/`

### Immediate visible Save synchronization

When a Save event arrives:

- existing `viewerEngagementKey(ideaId)` cache is patched only if it already exists;
- only `saved` changes;
- `sparked` and `idea_id` are preserved;
- missing per-Idea state is not synthesized.

### Authoritative recovery

Every Save event invalidates:

- `SAVED_LIBRARY_QUERY_KEY`;
- `VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX`.

Active Library and batch engagement queries therefore refetch current REST/PostgreSQL state.

No SavedLibrary row or saved timestamp is fabricated from websocket data.

### Reconnect

`sync.required` continues refreshing:

- messaging;
- notifications;

and now also refreshes:

- Saved Library;
- viewer engagement batch state.

No replay/event queue exists.

## Auth/privacy

Existing logout cleanup removes:

- notification private state;
- Saved Library cache;
- per-Idea engagement cache;
- all other non-session query state.

No JWT or new auth mechanism.

## Verification

Focused:

- MessagingRealtime: 8 tests PASS.
- RootLayout: 17 tests PASS.
- focused total: 2 files / 25 tests PASS.
- TypeScript PASS.
- ESLint PASS.

Final checkpoint gate:

- 64 files / 276 tests PASS.
- production build PASS — 207 modules.
- runtime audit: 0 vulnerabilities.
- diff check PASS.


## Real browser evidence

Three isolated Chromium profiles:

- A and B: same account;
- C: unrelated account.

Using existing published Idea 1.

Save from A, without reload:

- B Detail -> Saved;
- B active Library -> Idea added;
- B Search -> Saved;
- C -> unchanged;
- Spark -> unchanged.

Unsave from A, without reload:

- B Detail -> unsaved;
- B active Library -> Idea removed;
- B Search -> unsaved;
- C -> unchanged;
- Spark -> unchanged.

390px Library:

- width 390;
- scrollWidth 390;
- sticky header preserved.

Reconnect:

- Detail reconnect -> active engagement REST refetch;
- Library foreground reconnect -> authoritative Library REST refetch;
- post-reconnect Detail and Library matched final PostgreSQL unsaved state.

All disposable smoke accounts/sessions/services were removed.

## Explicit exclusions

No realtime expansion for:

- Spark;
- Follow;
- Comments;
- Creator Studio;
- moderation;
- presence/typing.

No offline queue, Background Sync, service-worker mutation replay, CRDT, native-app sync, new WebSocket, backend change, or new dependency.

## Next

1. Record/push the FE-SYNC-001 documentation checkpoint.
2. Stop after FE-SYNC-001 as requested.
