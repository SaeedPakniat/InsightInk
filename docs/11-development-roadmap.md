# 11 — Development Roadmap

This roadmap is dependency-driven rather than blindly following WSJF order.

Every phase follows:

~~~text
Learn → Build → Test → Document → Commit
~~~

## Phase 0 — Repository and fundamentals

### Learn

- Git basics;
- Python environment basics;
- HTTP request/response;
- frontend vs backend;
- REST overview;
- PostgreSQL overview.

### Build

- clean repository structure;
- backend/ and frontend/ directories;
- project README/docs;
- .gitignore;
- dependency strategy.

### Exit criteria

- repository is clean;
- environment can be recreated;
- developer understands what each top-level directory is for.

## Phase 1 — Django fundamentals

### Learn

- Django project vs app;
- settings;
- URL routing;
- request/response;
- models;
- migrations;
- admin;
- ORM.

### Build

- Django project;
- basic health/home route;
- initial custom User;
- PostgreSQL connection.

### Exit criteria

- Django runs locally;
- PostgreSQL works;
- migration flow is understood.

## Phase 2 — Core content model

### Learn

- ForeignKey;
- OneToOne;
- ManyToMany;
- constraints;
- indexes.

### Build

- User;
- CreatorProfile;
- Topic;
- UserInterest;
- Source;
- Idea;
- admin screens.

### Exit criteria

- admin can create real sample content;
- relationships are visible and understood.

## Phase 3 — REST API

### Learn

- serializers;
- validation;
- API views/viewsets;
- HTTP status codes;
- JSON;
- pagination.

### Build

- topics API;
- ideas API;
- creator API;
- feed baseline.

### Exit criteria

- APIs can be tested independently of frontend.

## Phase 4 — Authentication and roles

### Learn

- authentication vs authorization;
- Django permissions/groups;
- sessions/tokens;
- object ownership.

### Build

- register/login/logout;
- me/profile;
- Reader/Creator/Moderator/Admin permissions;
- admin-only moderator assignment.

### Exit criteria

- role matrix is enforced by tests.

## Phase 5 — Frontend foundations

### Learn

- HTML semantics;
- CSS/layout/responsive;
- JavaScript DOM/events/fetch;
- TypeScript basics;
- npm/package.json;
- Vite.

### Build

- frontend scaffold;
- design tokens;
- static layout;
- RTL/LTR foundation.

### Exit criteria

- frontend builds and runs;
- developer can explain toolchain.

## Phase 6 — React fundamentals

### Learn

- JSX;
- components;
- props;
- state;
- hooks;
- events;
- routing.

### Build

- navigation;
- IdeaCard;
- shared buttons/inputs;
- route skeletons matching product prototype.

## Phase 7 — Onboarding

Build:

- account flow;
- first-run explanation;
- topic selection;
- UI language selection;
- interests API integration.

This corresponds strongly to the highest WSJF epic.

## Phase 8 — Core feed

Build:

- real feed;
- pagination;
- idea cards;
- reading/listening estimate;
- idea detail;
- source display.

## Phase 9 — Engagement

Build:

- Spark;
- Save;
- Comments;
- Report comment;
- external share where supported.

## Phase 10 — Library

Build:

- saved ideas;
- reading/opening statistics after read-definition is decided;
- library filters.

Membership/eBooks are not required to block basic library.

## Phase 11 — Creators

Build:

- creator profiles;
- creator published ideas;
- follow/unfollow;
- creator public counts.

## Phase 12 — Explore and search

Build:

- query search;
- topic browsing;
- source/format filters;
- Persian text-normalization strategy.

## Phase 13 — Algorithmic recommendation

Build:

- explicit-interest score;
- save/spark affinity;
- follow signal;
- freshness/popularity;
- language fit;
- Jaccard related ideas;
- deterministic explanation.

No LLM.

## Phase 14 — Direct messaging persistence — COMPLETE

BE-DM-001 establishes the domain before any realtime infrastructure:

- Reader ↔ Creator conversations;
- explicit participant rules;
- unique Reader/Creator conversation pairs;
- PostgreSQL-persisted messages;
- REST conversation list/history/send;
- cursor pagination;
- read/unread state;
- message-report integration;
- participant-isolation and CSRF tests.

## Phase 15 — Messaging realtime delivery — COMPLETE

BE-RT-001 implements realtime delivery because the persistent messaging domain already exists:

- Django Channels + ASGI;
- Redis-backed channel layer;
- session-authenticated WebSocket lifecycle;
- account-scoped realtime groups;
- live `conversation.created`, `message.created`, and `messages.read` delivery;
- explicit `sync.required` reconnect/refetch behavior;
- two-session/device tests;
- real Redis integration smoke;
- graceful Redis-delivery failure without rolling back PostgreSQL state.

REST/PostgreSQL remains authoritative. WebSocket delivery is not a write source of truth.

### Frontend messaging integration — COMPLETE

FE-DM is implemented on top of the persistent REST messaging API and the existing `/ws/messaging/` account stream. REST remains authoritative, and reconnect continues to refetch through `sync.required`.

## Phase 16 — Notifications — BACKEND PERSISTENCE + REALTIME COMPLETE

NOTIF-001 implements the PostgreSQL-backed per-user notification foundation:

- notification list with cursor pagination;
- unread count;
- mark-one-read and mark-all-read;
- strict recipient isolation;
- session authentication and CSRF-preserved read mutations;
- atomic notification creation for `message_received`, `creator_followed`, `comment_received`, `idea_hidden`, and `idea_restored`;
- minimal navigation/refetch targets instead of copied content payloads;
- `notifications.0001_initial` migration.

NOTIF-RT layers best-effort in-app delivery on top of that persisted state:

- reuses the existing session-authenticated `/ws/messaging/` account socket;
- reuses `messaging.user.<user_id>` account groups;
- emits minimal `notification.created` events after PostgreSQL commit;
- delivers to every active session for the intended recipient only;
- keeps Redis/channel failure isolated from committed database state;
- preserves `sync.required` reconnect/refetch recovery;
- keeps existing messaging realtime events unchanged.

Frontend notification integration (FE-NOTIF) is now complete and reuses the same account socket for `notification.created` + `sync.required` invalidation/refetch.

Still deferred:

- realtime mark-one/mark-all synchronization;
- per-type preferences;
- `creator_published` fan-out and followed-creator batching;
- Web Push, only if compatibility/product requirements justify it.

PostgreSQL/REST remains authoritative; realtime notification delivery is only an invalidation/delivery signal.

## Phase 16.5 — Save/Library cross-device realtime sync — BACKEND COMPLETE

SYNC-001 extends the existing account stream without creating a second WebSocket:

- existing `PUT/DELETE /ideas/{id}/save/` REST behavior remains authoritative and idempotent;
- true Save creation emits `library.save.changed` with `saved=true`;
- true Save deletion emits the same event with `saved=false`;
- idempotent repeated PUT/DELETE emits no duplicate state-change event;
- payload is limited to `type`, `idea_id`, and `saved`;
- delivery occurs only from `transaction.on_commit`;
- existing `/ws/messaging/` and `messaging.user.<user_id>` are reused;
- every active authenticated session for the same account receives the event;
- unrelated/anonymous sessions do not;
- Redis failure cannot invalidate committed `SavedIdea` state;
- Library REST + viewer engagement state remain recovery truth;
- reconnect continues through `sync.required` + REST refetch;
- no migration was required.

Frontend handling of `library.save.changed` is deliberately separate from this backend checkpoint.

Explicit exclusions remain: native-app sync, offline mutation queue, Background Sync, service-worker mutation replay, CRDT/conflict resolution, Spark/Follow/Comment realtime, and a generic event bus.

## Phase 17 — TTS — BACKEND SEAM COMPLETE, ENGINE/UI PENDING

The provider-agnostic backend integration is now implemented:

- public published-Idea audio endpoint;
- fixed WAV response contract;
- server-controlled engine interface;
- explicit unconfigured-engine 503 behavior;
- private generated-audio cache;
- bounded Persian text normalization;
- no client-controlled model/path/shell arguments;
- no schema migration.

Piper itself is intentionally not installed yet.

Remaining Phase 17 work:

- install/test a concrete local engine;
- benchmark Persian + English voices;
- human audio review;
- browser/device compatibility evidence;
- frontend Listen/playback/progress/scrubbing/voice controls;
- browser `speechSynthesis` fallback decision if needed.

Do not treat the final TTS feature as complete until those remaining items are verified.

## Phase 18 — Membership/eBooks

Build only after core product is stable:

- eBook metadata/shelf;
- entitlement;
- membership state;
- payment provider if required for final submission;
- offline access if feasible.

## Phase 19 — Moderation completeness

Complete:

- report queues;
- moderation actions;
- user/content restrictions;
- moderator audit trail.

## Phase 20 — Hardening

- accessibility;
- old-device testing;
- performance;
- security review;
- bilingual polish;
- error handling;
- database indexes.

## Phase 21 — Deployment

- production settings;
- environment variables;
- database;
- HTTPS;
- static/media strategy;
- monitoring appropriate to project.

## Phase 22 — Final academic documentation

Create:

- architecture diagrams;
- ERD;
- final requirement traceability;
- screenshots;
- test results;
- measured limitations;
- installation guide;
- final LaTeX/PDF report.

## Project rule for moving between phases

Do not jump to a later “interesting” technology while an earlier dependency is incomplete.

Examples:

- do not build WebSockets before Save works over REST;
- do not tune recommendation before Idea/Topic data exists;
- do not add payment before basic Library works;
- do not add PWA complexity before responsive web UI is stable.
