# Backend State

- Current backend checkpoint: TTS backend integration seam.
- Status: COMPLETE for provider-agnostic backend integration; concrete speech engine remains intentionally unconfigured.
- Starting repository checkpoint: `f6329faa282bee094f9f4b1f983589170cd08010` (`docs(frontend): record save sync checkpoint`), equal to `origin/master` before this task.
- Implementation SHA: `d8bd7b2ba45c844ce8da8f4ad36a73bbf0525924` (`feat(tts): add backend engine integration seam`).
- Piper is NOT installed in the InsightInk project environment.
- The temporary external Piper spike environment created before the user's scope correction was removed.
- No Piper/ONNX model, generated WAV/MP3, or other TTS binary is tracked in the repository.
- No frontend production file was changed.

## API contract

Published Ideas expose:

`GET /api/v1/ideas/{idea_id}/audio/`

- permission surface is public, matching public Idea reads;
- the endpoint resolves the Idea through `public_idea_queryset()`;
- Draft, Hidden and Withdrawn Ideas return 404 before any engine invocation;
- successful concrete-engine output is streamed as `audio/wav`;
- output filename is `idea-<id>.wav`;
- unsupported TTS language returns HTTP 422 with code `tts_language_unsupported`;
- current default unconfigured engine returns HTTP 503 with code `tts_engine_not_configured`;
- invalid configured-engine WAV output returns bounded HTTP 503 `tts_generation_failed`.

## Provider boundary

- Django app: `tts`.
- Engine protocol: `tts.engines.TTSEngine`.
- Required concrete method: `synthesize(text, language) -> bytes`.
- Concrete engine must return a complete WAV file.
- Engine selection is server-controlled through `TTS_ENGINE_CLASS`.
- Default: `tts.engines.UnconfiguredTTSEngine`.
- Engine instances are cached in-process so a future local model can be loaded once rather than per request.
- The client cannot select engine/model paths, executable paths, output paths, or shell arguments through the endpoint.
- A future Piper adapter should implement the existing protocol rather than alter the API/view/access layer.

## Language/text handling

Current TTS language boundary:

- `fa`
- `en`

The backend synthesis copy is built from Idea title + body.

Bounded deterministic normalization:

- Unicode NFC;
- collapse unusual whitespace;
- Persian Arabic yeh `ي` -> `ی`;
- Persian Arabic kaf `ك` -> `ک`.

Stored Idea text is never mutated.

No digit conversion, URL expansion, transliteration or large NLP subsystem was added.

## Cache

- Default private cache path: `backend/.tts-cache/`.
- The path is Git-ignored.
- It is deliberately outside `MEDIA_ROOT`, so cached audio is not independently exposed through Django media serving.
- Cache identity contains:
  - cache schema version;
  - Idea id;
  - Idea `updated_at`;
  - language;
  - engine `cache_namespace`.
- Updating Idea content therefore invalidates the active cache key.
- A future engine must change `cache_namespace` when voice/model/settings change.
- Cache writes use a unique temporary file plus atomic replace.
- Current limitation: superseded cache entries are not garbage-collected automatically.

## Verification

Focused TTS backend tests:

- 9/9 PASS.

Focused coverage includes:

- default unconfigured-engine 503;
- fake-engine WAV streaming;
- exact `audio/wav` response;
- published/non-public Idea access boundary;
- Persian normalization without database mutation;
- bounded English normalization;
- unsupported-language rejection;
- cache reuse;
- cache invalidation after Idea update;
- rejection/ignoring of client model/voice/output-path injection attempts;
- invalid engine audio rejection.

Full backend regression:

- 449/449 PASS.

Quality gates:

- `manage.py check`: PASS;
- `makemigrations --check --dry-run`: No changes detected;
- `pip check`: No broken requirements found;
- `git diff --check`: PASS.

No schema migration was required or created.

## Existing accepted backend features retained

- messaging persistence + realtime remain authoritative through PostgreSQL/REST with Channels/Redis delivery;
- persisted notifications + `notification.created` remain implemented;
- Save/Library backend realtime sync via `library.save.changed` remains implemented;
- existing account-level WebSocket remains `/ws/messaging/`;
- PostgreSQL/REST remains recovery truth for realtime features.

## Deliberate exclusions

This checkpoint does NOT implement:

- Piper installation/runtime;
- Piper adapter;
- Persian/English real voice selection;
- TTS performance benchmarks;
- subjective audio-quality review;
- voice selector API;
- frontend Listen button/player;
- playback progress/scrubbing/speed controls;
- browser `speechSynthesis` fallback;
- cloud/paid TTS;
- Celery;
- separate TTS microservice;
- cloud audio storage.

Next TTS task when explicitly requested: install/evaluate the chosen local engine and implement only the concrete adapter behind the existing `TTSEngine` contract.
