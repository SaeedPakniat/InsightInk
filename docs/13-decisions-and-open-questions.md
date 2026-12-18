# 13 — Architecture Decisions and Open Questions

This file acts as a lightweight ADR register.

## Confirmed decisions

### D-001 — Backend framework

**Decision:** Django.

Reason:

- learning objective;
- strong relational ORM;
- authentication/admin foundation;
- Python ecosystem;
- good fit for content/community application.

Status: Accepted.

### D-002 — Backend architecture

**Decision:** Modular monolith.

Rejected for now:

- microservices.

Reason: project scale and learning/maintenance cost.

Status: Accepted.

### D-003 — API style

**Decision:** REST with Django REST Framework.

Rejected:

- GraphQL as baseline.

Status: Accepted.

### D-004 — Database

**Decision:** PostgreSQL for the actual project.

Reason: source NFR-11 requires SQL relational storage and the domain is strongly relational.

Status: Accepted.

### D-005 — Frontend

**Decision:** React + TypeScript + Vite.

Reason:

- builds on existing JavaScript knowledge;
- valuable learning/resume path;
- clean separation from Django;
- supports responsive web/PWA architecture.

Status: Accepted.

### D-006 — Delivery

**Decision:** Web/PWA first.

Reason:

- old-device population;
- avoids native-wrapper minimum OS constraints;
- one frontend codebase.

Status: Accepted.

### D-007 — Product languages

**Decision:** Persian primary, English secondary; both from the beginning.

Status: Accepted.

### D-008 — Roles

**Decision:** Reader/User, Creator, Moderator, Admin.

Admin assigns moderators. Moderator is a supervisor with bounded permissions.

Status: Accepted.

### D-009 — Creator model

**Decision:** Creator is a User with an optional CreatorProfile/capabilities, not an unrelated account class.

Status: Accepted.

### D-010 — Recommendation

**Decision:** deterministic algorithmic recommendation.

Explicit exclusions:

- LLM;
- RAG;
- embeddings;
- vector DB;
- agents;
- prompts.

Status: Accepted.

### D-011 — Realtime

**Decision:** REST/PostgreSQL remains authoritative. Reader ↔ Creator messaging persists through the REST/database path first. Realtime delivery is layered on top with Django Channels and Redis and must never become an authoritative write path.

BE-RT-001 implements one session-authenticated account WebSocket at `/ws/messaging/`. Each active session joins `messaging.user.<user_id>`. NOTIF-RT and SYNC-001 both reuse that same account-level socket/group rather than creating parallel realtime subsystems. Domain delivery events are scheduled only with `transaction.on_commit`, so Redis delivery observes committed state. Reconnect does not replay missed events; the server emits `sync.required` and clients refetch authoritative REST state. WebSocket application writes are rejected with `rest_write_required`.

Status: Accepted and implemented for messaging, notifications, and backend Save/Library delivery.

### D-012 — Background jobs

**Decision:** no Celery baseline dependency.

Add a task queue only if an implemented feature demonstrates a real need.

Status: Accepted.

### D-013 — State management

**Decision:** React state/context + TanStack Query initially.

Do not add Redux/Zustand without demonstrated need.

Status: Accepted.

### D-014 — Authentication transport and account identity

**Decision:** Use Django session/cookie authentication through DRF's
`SessionAuthentication`, with a preferred same-origin frontend and API deployment.
Production session cookies are secure and HttpOnly, and CSRF protection remains
enabled.

The canonical account identity is a required, unique email address. The custom User
continues to extend `AbstractUser`, removes `username`, and sets
`USERNAME_FIELD = "email"`.

Canonical authentication routes:

```text
POST /api/v1/auth/register/
POST /api/v1/auth/login/
POST /api/v1/auth/logout/
GET  /api/v1/me/
```

JWT, DRF token authentication, custom bearer/refresh tokens, and OAuth/social
authentication are excluded unless a future demonstrated need results in a new
decision.

Status: Accepted and locked.

### D-015 — Persistent notification state and privacy

**Decision:** Store in-app notifications in PostgreSQL as recipient-owned state and expose them through authenticated REST APIs before adding realtime notification delivery.

NOTIF-001 supports `message_received`, `creator_followed`, `comment_received`, `idea_hidden`, and `idea_restored`. Notification creation is atomic with the domain mutation that produces it. Recipient-scoped list/count/read operations never expose or mutate another user's rows.

Notification payloads carry minimal safe navigation metadata. In particular, `comment_received` contains comment/idea identifiers only, not comment text; moderation hide/restore notifications do not expose moderator identity.

NOTIF-RT now reuses the existing Channels + Redis account stream for a minimal post-commit `notification.created` event containing only `notification_id` and `notification_type`. PostgreSQL/REST remains authoritative; Redis failure cannot invalidate committed notification/domain state, and reconnect recovery uses `sync.required` + REST refetch.

`creator_published`, followed-creator batching, preferences, Web Push, and realtime mark-read synchronization remain deferred. FE-NOTIF is implemented.

Status: Accepted and implemented for persistent + realtime in-app notification delivery.

### D-016 — Save/Library cross-device delivery

**Decision:** Keep `SavedIdea` in PostgreSQL and the existing Save REST endpoint as authoritative state. SYNC-001 adds only a minimal post-commit `library.save.changed` hint on the existing authenticated account WebSocket/group.

A true Save creation emits `{"type":"library.save.changed","idea_id":<id>,"saved":true}`. A true deletion emits the same shape with `saved=false`. Idempotent repeated PUT/DELETE does not emit duplicate state-change events.

Delivery reuses `/ws/messaging/`, `messaging.user.<user_id>`, and the existing shared account publisher. Redis failure is isolated after commit; Library REST and viewer engagement state remain recovery truth. Reconnect continues through `sync.required` + REST refetch.

No native-app synchronization, offline mutation queue, Background Sync, service-worker replay, CRDT/conflict resolution, or generic event bus is introduced. Frontend Save/Library realtime handling is a separate task.

Status: Accepted and implemented for backend Save/Library delivery.

## Open questions

### Q-001 — Repository/product naming

Current repository directory: InkSight.

Product name: InsightInk.

Decision needed later: rename repository or keep repository name.

### Q-002 — Exact minimum browser/device support

Goal is very old-device friendliness.

Need empirical tests before locking an exact guarantee.

Candidate evaluation target:

- older iOS/Safari around iOS 12+;
- older Android around Android 7+.

These are not yet guaranteed.

### Q-004 — Social sign-in

Source onboarding story mentions email or social sign-in.

Need final bachelor-project decision:

- implement Google/social sign-in;
- or treat email login as MVP and document social sign-in as partial/deferred.

### Q-005 — Creator publishing interface — resolved

Creator Studio is implemented in the frontend with Creator profile management, custom Source creation and Idea draft/publish lifecycle. Django Admin remains available for administrative content operations, but the product no longer depends on Admin as its only Creator publishing interface.

### Q-006 — Definition of “read”

Library story requests ideas read this month.

Need a measurable product definition:

- detail opened;
- minimum dwell time;
- explicit completion;
- TTS completion threshold.

Must be decided before analytics implementation.

### Q-007 — TTS engine/voice selection

The backend integration seam is now fixed and provider-agnostic:

- published-Idea audio endpoint;
- server-controlled engine class;
- WAV response;
- private cache;
- Persian/English language boundary.

Current explicit decision: do **not** install Piper yet. The default backend engine remains an unconfigured placeholder.

Frontend status: the Idea Detail TTS UI is implemented against the provider-agnostic endpoint. It uses native browser audio controls plus playback-speed selection and handles the current unconfigured-engine/unsupported-language failures. The unresolved decision is now engine/voice quality and deployment, not frontend control architecture.

Still unresolved and requiring a later technical spike:

- concrete local engine selection/installation;
- Persian and English voice selection;
- measured synthesis performance;
- subjective listening quality;
- old-device/browser compatibility;
- whether browser/device `speechSynthesis` is needed as fallback.

### Q-008 — Membership/payment

Need decide whether the final university submission requires real payment integration or a documented/demo membership flow.

Raw card data is out of scope regardless.

### Q-009 — eBook licensing/content

For academic demo, use legally safe demo/public-domain content.

Real commercial licensing is a business/legal issue outside software implementation.

### Q-010 — Offline eBook depth

Need decide whether offline download is:

- fully implemented;
- demonstrated with one sample;
- documented as stretch requirement.

### Q-011 — Push notifications

Because old iOS/browser support varies, decide after compatibility testing whether final project includes:

- in-app only;
- Web Push where supported;
- both.

### Q-012 — Source story “Summarize in 30s”

Conflicts with explicit no-generative-AI scope.

Current status: out of scope unless implemented through manually authored short content/non-generative alternative.

## Decision update rule

When an open question is resolved:

1. move it to Confirmed decisions;
2. record the reason;
3. update affected architecture/requirement files;
4. update implementation tests/documentation if code already exists.
