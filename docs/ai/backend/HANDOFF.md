# Backend Handoff

- Current checkpoint: provider-agnostic TTS backend integration seam.
- Status: COMPLETE for backend contract/caching/security; engine implementation intentionally blank.
- Starting SHA: `f6329faa282bee094f9f4b1f983589170cd08010`.
- Implementation SHA: `d8bd7b2ba45c844ce8da8f4ad36a73bbf0525924` (`feat(tts): add backend engine integration seam`).
- Piper is not installed and no TTS model/audio binary is committed.

## Endpoint

~~~text
GET /api/v1/ideas/{idea_id}/audio/
~~~

The endpoint is public only because it follows the existing public published-Idea surface.

Before synthesis it resolves through `public_idea_queryset()`.

Therefore:

- Published -> eligible for TTS;
- Draft -> 404;
- Hidden -> 404;
- Withdrawn -> 404.

## Current default behavior

The configured default engine is:

`tts.engines.UnconfiguredTTSEngine`

Until a concrete engine is installed, a published Idea returns:

~~~json
{
  "detail": "Text-to-speech engine is not configured on this server.",
  "code": "tts_engine_not_configured"
}
~~~

HTTP status: 503.

This is deliberate. The backend does not fabricate audio or silently fall back to a cloud service.

## Future engine contract

A concrete engine implements:

~~~python
class TTSEngine(Protocol):
    cache_namespace: str

    def synthesize(self, *, text: str, language: str) -> bytes:
        ...
~~~

Return value must be a complete WAV file.

Set the engine class through trusted server configuration:

`TTS_ENGINE_CLASS`

A future Piper adapter should fit behind this interface.

Do not change the public endpoint merely to install Piper later.

## Security

The client never controls:

- model path;
- voice model path;
- executable path;
- output path;
- shell command;
- arbitrary engine class.

The view accepts only the Idea id from the URL.

Engine selection comes from server settings.

The service validates the returned bytes as a WAV container before caching.

If a future adapter uses subprocesses, use argument arrays and server-owned paths; never shell-interpolate Idea text or request data.

## Languages

Currently accepted for the backend TTS path:

- `fa`
- `en`

Other Idea languages return HTTP 422 `tts_language_unsupported`.

## Text normalization

Synthesis works on a copy of Idea text.

Applied:

- NFC;
- whitespace collapse;
- `ي -> ی` for Persian;
- `ك -> ک` for Persian.

Stored Idea title/body are not modified.

No aggressive Persian NLP or digit/URL rewriting exists yet.

## WAV / browser contract

Configured engines must return WAV.

The endpoint streams:

`Content-Type: audio/wav`

This is directly playable by normal browser audio APIs and keeps the first backend integration free of transcoding complexity.

## Cache

Default:

`backend/.tts-cache/`

Properties:

- Git-ignored;
- outside public `MEDIA_ROOT`;
- keyed by cache schema + Idea id + Idea update timestamp + language + engine namespace;
- content update -> new key;
- voice/model/settings change -> engine adapter must change `cache_namespace`;
- unique temporary file + atomic replace protects concurrent cache writes.

Current known limitation: stale superseded cache files are not automatically garbage-collected.

## Verification

Focused:

- 9/9 TTS tests PASS.

Full backend:

- 449/449 PASS.

Checks:

- Django check PASS;
- migration drift none;
- pip check clean;
- diff check PASS.

No migration was created.

No Piper dependency appears in the main venv.

Repository scan found no ONNX/WAV/MP3 assets.

## Frontend boundary

No frontend production file was touched.

No:

- Listen button;
- player;
- progress;
- scrubber;
- speed control;
- voice selector;
- browser speechSynthesis integration

was added.

## Next engine task

When requested:

1. install/evaluate the chosen local engine;
2. implement one concrete adapter behind `TTSEngine`;
3. select Persian and English voices;
4. benchmark short + Idea-length text;
5. perform human listening review;
6. set a stable engine `cache_namespace`;
7. then build the frontend TTS feature separately.

The current backend seam should not need redesign for that work.
