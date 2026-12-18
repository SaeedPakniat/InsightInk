# Frontend Handoff

- Current task: FE-027 — Frontend Closeout.
- Starting checkpoint: `7f42260f44e9a2b48c0016e33dbcb4fad3b7abd6`.
- FE-027 implementation commit: `c05ec2625d15a45472028d6d186f85a549fe5879`.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- New dependencies: none.
- Backend production changes: none.

## New frontend capability — TTS

Idea Detail now has a localized on-demand TTS panel.

Contract:

`GET /api/v1/ideas/{ideaId}/audio/`

Behavior:

- no automatic request;
- native HTML audio controls on WAV success;
- 0.75× / 1× / 1.25× / 1.5× / 2× playback speed;
- `en/fa` support boundary;
- no request for unsupported content languages;
- localized `tts_engine_not_configured`, `tts_language_unsupported`, `tts_generation_failed` and 404 handling;
- retry;
- AbortSignal + object URL cleanup.

Voice/model/engine selection is intentionally not exposed to the client.

The backend is currently unconfigured, so real browser testing verifies the explicit 503 UI. Successful WAV playback is covered at the frontend transport/component boundary with a WAV Blob.

## New frontend capability — Creator Directory

Public route:

`/creators`

Contract:

`GET /api/v1/creators/`

Safe fields only:

- id;
- display name;
- FA/EN bio;
- avatar;
- verified;
- follower/Spark/Idea public counts.

Creator Directory is linked from anonymous and authenticated navigation and preserves backend ordering.

## Hardening

Chromium critical flow now permanently covers:

- public Creator Directory;
- Creator Directory accessibility;
- TTS Prepare + unavailable-state handling;
- existing auth/feed/Idea/Spark/Save/comment/Library flow;
- mobile keyboard/focus;
- reduced motion.

The Library smoke wait was repaired to require the actual lazy route root, preventing a false positive on stale Idea Detail DOM.

Firefox 162 production render verifies TTS controls on Idea Detail at desktop and compact RTL widths.

PWA smoke remains passing with no cached API entries.

## Verification summary

Focused:

- 6 files / 23 tests PASS.

Final checkpoint verification:

- 67 files / 289 tests PASS;
- TypeScript PASS;
- ESLint PASS;
- build 210 modules;
- Prettier PASS;
- runtime audit 0 vulnerabilities;
- diff check PASS.

Bundle:

- Creator Directory ~3.82 KB / 1.09 KB gzip;
- Idea Detail + TTS ~24.73 KB / 6.10 KB gzip;
- main ~330.78 KB / 99.15 KB gzip;
- no >500 KB warning.

Live Chromium review:

- 5 real Creator cards;
- no private email-like data;
- 1440/1024 authenticated nav clean;
- real backend TTS 503 handled;
- unsupported Spanish Idea does not expose Prepare;
- Persian TTS localized;
- 390px Persian Directory no overflow.

## What is genuinely still blocked

### No backend contract

Frontend cannot honestly implement yet:

- privacy export/account deletion;
- OAuth/social login;
- membership/eBooks/payment.

### TTS engine

Frontend controls are complete, but real generated speech still needs:

- concrete local engine;
- Persian/English voices;
- human listening/performance evidence;
- production cache policy;
- device playback validation.

### Compatibility

Current Chromium/Firefox/PWA evidence is strong, but physical old Android/iOS minimum-version support remains unverified.

## Frontend closeout

All frontend feature work that can be implemented against current committed backend contracts is complete. Further frontend feature work should open only when:

- a missing backend/product contract lands;
- the TTS engine is configured and real-audio device validation is possible;
- staging/production-like validation discovers a concrete defect.
