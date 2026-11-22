# Backend Handoff

- Current checkpoint: SYNC-001 — Realtime Cross-Device Save/Library Synchronization.
- Status: COMPLETE.
- Starting SHA: `1cac70977d98c6cc6ffa6bb5b61eacd1db3af3b8`.
- Implementation SHA: `224821b6c7d7cfb11587fa185b7e5c192061fe54` (`feat(engagement): sync saved ideas across sessions`).
- PostgreSQL `SavedIdea` + REST remain authoritative. WebSocket is delivery only.

## Existing REST contract

No public Save API contract was changed:

~~~text
PUT    /api/v1/ideas/{idea_id}/save/
DELETE /api/v1/ideas/{idea_id}/save/
GET    /api/v1/library/saved/
GET    /api/v1/me/engagement/?idea_ids=...
~~~

The Save endpoint still requires Django session authentication and CSRF for writes.

Only published Ideas are mutable through the public Save endpoint. Draft/Hidden/Withdrawn Ideas remain 404.

## Realtime architecture

SYNC-001 reuses the existing account-level Channels + Redis infrastructure.

Route:

`/ws/messaging/`

Account group:

`messaging.user.<user_id>`

Shared publisher:

`messaging.realtime.publish_user_event(...)`

Save-specific scheduler:

`engagement.realtime.schedule_saved_idea_changed(...)`

No `/ws/library/`, `/ws/save/`, or `/ws/sync/` route exists.

## Event contract

Save:

~~~json
{
  "type": "library.save.changed",
  "idea_id": 123,
  "saved": true
}
~~~

Unsave:

~~~json
{
  "type": "library.save.changed",
  "idea_id": 123,
  "saved": false
}
~~~

Only these three fields are emitted.

Not transmitted:

- user id;
- email;
- Idea body;
- Creator data;
- Source data;
- session identifiers;
- full SavedIdea serialization;
- arbitrary metadata.

The authenticated account identity is already established by the socket/session.

## Idempotent change semantics

`save_idea(...)` uses `SavedIdea.objects.get_or_create`.

- newly created row -> schedule one `saved=true`;
- existing row -> no event.

`unsave_idea(...)` deletes only the current user's matching row.

- actual deletion -> schedule one `saved=false`;
- already absent -> no event.

Both API operations remain HTTP 204 and idempotent.

## Transaction boundary

Both Save/Unsave services are atomic.

The realtime scheduler registers `transaction.on_commit(...)`.

Therefore:

- no event is visible before successful commit;
- an outer rollback removes the Save state and discards the pending event;
- WebSocket delivery never becomes the write source of truth.

## Redis failure isolation

The existing shared publisher contains Redis/Channels delivery failures after commit.

If Redis fails:

- REST still succeeds after a committed Save/Unsave;
- PostgreSQL remains correct;
- Library REST reflects the correct saved set;
- viewer engagement state reflects the correct `saved` boolean;
- only the live hint may be missed.

## Reconnect / sync.required

Every successful connection/reconnection still receives:

~~~json
{
  "type": "sync.required",
  "reason": "connected"
}
~~~

There is no replay queue.

The future frontend Save/Library realtime integration must refetch authoritative Library/viewer engagement queries after `sync.required`.

## Multi-session / privacy

All active authenticated sessions for the same account receive the same Save change because they share `messaging.user.<user_id>`.

An unrelated authenticated user's socket receives nothing.

Anonymous sockets remain rejected.

No arbitrary user/group subscription exists.

## Verification

- focused SYNC-001: 10/10 PASS;
- messaging + notification + Save realtime regression: 33/33 PASS;
- affected domains (`engagement library messaging notifications creators content moderation`): 314/314 PASS;
- full backend: 440/440 PASS;
- `manage.py check`: PASS;
- `makemigrations --check --dry-run`: no changes detected;
- `pip check`: clean;
- `git diff --check`: PASS.

Previous backend baseline: 430.

## Real Redis smoke

Result:

`SYNC001_REAL_REDIS_SMOKE_PASS`

Using temporary Redis on `127.0.0.1:6380`:

- session A and session B for the same account both received exact `saved=true`;
- PostgreSQL contained `SavedIdea`;
- Library REST contained the Idea;
- session A and session B both received exact `saved=false` after DELETE;
- PostgreSQL no longer contained `SavedIdea`;
- Library REST was empty;
- unrelated authenticated socket received no Save/Unsave event;
- reconnect emitted `sync.required`;
- REST after reconnect recovered the authoritative unsaved state.

Cleanup verified zero disposable SYNC smoke users, Ideas, Sources, or SavedIdea rows. The temporary Redis container was stopped.

## Schema

No migration was required or created.

## Frontend boundary

SYNC-001 is backend-only.

No frontend production file was changed.

The current frontend account socket does not yet consume `library.save.changed`; that work is a separate frontend task.

## Explicit exclusions

SYNC-001 does not implement:

- native-app synchronization;
- offline write queue;
- Background Sync;
- service-worker mutation replay;
- CRDT/conflict resolution;
- Spark realtime;
- Follow realtime;
- Comment realtime;
- Creator Studio realtime;
- moderation realtime;
- generic event bus;
- durable socket queue or replay log.

Stop at this backend checkpoint.
