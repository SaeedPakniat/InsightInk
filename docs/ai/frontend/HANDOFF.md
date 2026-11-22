# Frontend Handoff

- Current task: FE-SYNC-001 — Realtime Save/Library Cross-Device Integration.
- Starting checkpoint: `3fe45db3b751c8799cfa9d471f412eef4bcf2990`.
- FE-SYNC-001 implementation commit: `94261d397a34e3c08a04bbf1196d821a433bbcc9`.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- Backend contract changed: no.
- New frontend dependencies: none.

## Event consumed

Exact event:

~~~ts
{
  type: 'library.save.changed'
  idea_id: number
  saved: boolean
}
~~~

No broader payload is expected.

## Socket architecture

FE-SYNC-001 reuses the accepted account-level socket:

`/ws/messaging/`

No new websocket/provider/event bus was created.

Messaging and notification realtime handling remains in the same existing provider.

## Cache behavior

Incoming `library.save.changed`:

1. patches an existing `viewerEngagementKey(ideaId)` cache entry;
2. changes only `saved`;
3. preserves Spark;
4. leaves a missing per-Idea cache missing;
5. invalidates `SAVED_LIBRARY_QUERY_KEY`;
6. invalidates `VIEWER_ENGAGEMENT_BATCH_QUERY_PREFIX`.

This gives immediate visible Save-button convergence where engagement state is hydrated while REST refetch remains authoritative for Library and active batch state.

## sync.required

Reconnect now invalidates:

- messaging query namespace;
- notification query namespace;
- Saved Library;
- viewer engagement batch state.

There is no replay queue.

## Existing writes

Unchanged:

- `PUT /api/v1/ideas/{ideaId}/save/`
- `DELETE /api/v1/ideas/{ideaId}/save/`

WebSocket events never trigger Save/Unsave writes.

## Logout/privacy

Existing logout removes all private non-session queries.

Tests now explicitly verify Saved Library and per-Idea engagement caches disappear alongside notification state.

## Automated verification

Focused:

- 2 files / 25 tests PASS;
- MessagingRealtime: 8 PASS;
- RootLayout: 17 PASS;
- TypeScript PASS;
- ESLint PASS.

Final checkpoint verification:

- 64 files / 276 tests PASS;
- build PASS — 207 modules;
- runtime audit 0 vulnerabilities;
- diff check PASS.


## Real browser smoke

Same-account Session A + B and unrelated Session C:

### Save

A Save -> without reload:

- B Detail Saved;
- B active Library added Idea;
- B Search Saved;
- C unchanged;
- Spark unchanged.

### Unsave

After waiting for A's first mutation to settle:

A Unsave -> without reload:

- B Detail unsaved;
- B active Library removed Idea;
- B Search unsaved;
- C unchanged;
- Spark unchanged.

Final PostgreSQL state:

- SavedIdea absent for both disposable accounts;
- Spark absent for both disposable accounts.

### Reconnect

Forced backend restart:

- Detail websocket reconnect triggered active engagement REST refetch;
- foreground Library reconnect triggered `GET /api/v1/library/saved/`;
- post-reconnect Detail remained unsaved/Spark unchanged;
- Library remained empty.

### Compact

390px active Library:

- no horizontal overflow;
- sticky shell preserved.

All disposable users, sessions, Chromium profiles, Redis and temporary smoke files were removed.

## Explicitly unchanged/excluded

No backend production changes.
No new dependencies.
No new websocket.
No realtime Spark/Follow/Comments/Studio/moderation/presence/typing.
No offline mutation queue, Background Sync, service-worker replay, CRDT or native-app sync.

## Pending repository actions

- documentation checkpoint commit;
- normal push to `origin/master`;
- verify clean `HEAD == origin/master`;
- stop after FE-SYNC-001.
