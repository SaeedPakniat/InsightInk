# Frontend State

- Task: FE-027 — Frontend Closeout: TTS Controls, Creator Directory and Final Hardening.
- Status: IMPLEMENTED, VERIFIED and checkpointed.
- Starting repository checkpoint: `7f42260f44e9a2b48c0016e33dbcb4fad3b7abd6`.
- FE-027 implementation checkpoint: `c05ec2625d15a45472028d6d186f85a549fe5879`.
- Branch: `master`; starting HEAD matched `origin/master`.
- Backend source of truth: current committed backend including TTS seam at `7f42260`.
- New npm dependencies: none.
- Backend production files changed by FE-027: none.

## Delivered

### TTS frontend

Public Idea Detail now consumes:

`GET /api/v1/ideas/{ideaId}/audio/`

The UI provides:

- explicit Prepare audio action;
- no eager audio request;
- native audio play/pause/progress/scrubbing on successful WAV;
- playback speed 0.75×–2×;
- EN/FA localization;
- supported-language boundary matching backend `en/fa`;
- bounded 503/422/404/generation error UX;
- retry;
- request abort/object-URL cleanup.

No client voice/model/engine selector is added.

Current real backend still returns `tts_engine_not_configured`; browser smoke confirms this is handled without breaking Idea Detail.

### Creator Directory

New public route:

`/creators`

Uses exact existing public Creator list serializer.

Includes:

- authenticated + anonymous shell navigation;
- EN/FA;
- RTL/LTR;
- avatar fallback;
- verification;
- public bio fallback;
- public Idea/follower/Spark counts;
- profile links;
- loading/error/retry/empty states;
- responsive card grid.

No email/private account data is displayed.

### Hardening

Durable Chromium critical-flow smoke now includes:

- Creator Directory render/accessibility;
- TTS engine-unavailable UI;
- real Library route-root wait to prevent a lazy-route false positive.

Firefox production smoke now asserts TTS panel/Prepare control at 1440 and 390 widths.

PWA smoke remains green.

## Verification

Focused TTS/Creator set:

- 6 files / 23 tests PASS.
- TypeScript PASS.
- ESLint PASS.
- Prettier PASS.

Final checkpoint verification:

- 67 files / 289 tests PASS.
- production build PASS — 210 modules.
- runtime audit: 0 vulnerabilities.
- diff check PASS.

Hardening:

- Chromium 159 critical-flow PASS;
- Creator Directory unnamed interactive controls: 0;
- TTS unavailable state PASS;
- Firefox 162 production render PASS at desktop + 390px with TTS controls;
- PWA installability/offline smoke PASS.

Live browser review:

- public Directory: 5 real Creators, no email-like text, no overflow;
- authenticated shell 1440/1024: Creators nav clean;
- English TTS 503: localized bounded UI;
- Spanish unsupported TTS: no request action;
- Persian TTS: localized bounded UI;
- Persian Creator Directory 390×844: no horizontal overflow.

## Remaining blockers outside current frontend contract

No live backend route/domain exists for:

- privacy export/account deletion lifecycle;
- OAuth/social login;
- membership/eBooks/payment.

Web Push remains a separate backend/product decision.

TTS real speech output still requires a configured local engine/voices.

Physical old Android/iOS compatibility cannot be honestly claimed from this environment.

## Next

Frontend feature implementation is closed for all currently committed backend contracts. Next work belongs to one of these categories:

1. configure/validate the real TTS engine and voices;
2. deployment/staging integration;
3. implement new frontend scope only after the missing backend/product contracts are accepted;
4. repair any defect discovered by staging or physical-device validation.
