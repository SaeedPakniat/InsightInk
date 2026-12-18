# 16 — TTS Backend Integration Seam

## Status

Backend integration seam: implemented.

Concrete speech engine: intentionally not configured.

Piper: not installed in the InsightInk environment and no voice/model files are stored in the repository.

Frontend TTS controls: implemented on public Idea Detail.

This checkpoint prepares the backend so a local engine can be added later without redesigning Idea access, HTTP delivery, caching, or security boundaries.

## Public API contract

Published Ideas expose:

~~~text
GET /api/v1/ideas/<idea_id>/audio/
~~~

The endpoint uses the same published-Idea visibility rule as public Idea reads.

Draft, Hidden, Withdrawn, or otherwise non-public Ideas return HTTP 404 before any TTS engine is invoked.

When no engine is configured, the current response is HTTP 503:

~~~json
{
  "detail": "Text-to-speech engine is not configured on this server.",
  "code": "tts_engine_not_configured"
}
~~~

When a configured engine succeeds, the endpoint streams:

~~~text
Content-Type: audio/wav
Content-Disposition: inline; filename="idea-<id>.wav"
~~~

WAV is intentionally the first backend contract because modern browsers can play it directly and it avoids premature transcoding.

## Engine boundary

The server-controlled engine contract is:

~~~python
class TTSEngine(Protocol):
    cache_namespace: str

    def synthesize(self, *, text: str, language: str) -> bytes:
        ...
~~~

A concrete engine must return a complete WAV file.

The default implementation is:

~~~text
tts.engines.UnconfiguredTTSEngine
~~~

Configured by:

~~~text
TTS_ENGINE_CLASS
~~~

The client cannot submit:

- model paths;
- voice model paths;
- executable names;
- output paths;
- shell arguments.

A future Piper adapter should be a normal Python class implementing this interface. If a subprocess is ever used, argument lists must be passed without shell interpolation and every executable/model path must remain server-controlled.

## Language scope

The current backend contract accepts:

- Persian: `fa`;
- English: `en`.

Other Idea languages receive HTTP 422 with `tts_language_unsupported`.

This is a TTS support boundary only. It does not change the application's broader content-language model.

## Text preparation

Stored Idea text is never modified.

The synthesis copy applies only bounded deterministic cleanup:

- Unicode NFC normalization;
- whitespace collapse;
- Persian Arabic-yeh `ي` -> Persian yeh `ی`;
- Persian Arabic-kaf `ك` -> Persian kaf `ک`.

No digit rewriting, URL expansion, transliteration, or large NLP preprocessing is implemented yet.

The generated speech text is the Idea title followed by its body.

## Private cache

Generated WAV files are cached below:

~~~text
backend/.tts-cache/
~~~

The path is Git-ignored and is outside Django's public `MEDIA_ROOT`.

This matters because a cached file for an Idea that is later withdrawn or hidden must not remain reachable through an independent static media URL.

Cache identity includes:

- cache schema version;
- Idea id;
- Idea `updated_at`;
- Idea language;
- engine `cache_namespace`.

Changing Idea content therefore produces a new cache entry. A future engine must change `cache_namespace` when its selected voice/model/settings change.

Current limitation: superseded cache files are not garbage-collected automatically. For the academic prototype this is acceptable; bounded cleanup can be added if generated audio volume becomes meaningful.

Cache writes use a unique temporary file followed by an atomic replace.

## Security boundary

The endpoint accepts no model/voice/output-path parameters.

Engine selection is server-side configuration only.

The endpoint checks public Idea visibility before synthesis.

The service validates that the engine returned a WAV container before caching/streaming it.

An invalid engine result returns a bounded HTTP 503 `tts_generation_failed` response.

## Browser playback

The backend response is `audio/wav`.

The frontend now exposes an on-demand TTS panel on public Idea Detail. It does not request audio until the user chooses **Prepare audio**. Successful WAV responses are attached to a native HTML `<audio controls>` element, which provides browser-native play/pause, progress and seek/scrub behavior. InsightInk adds a bounded playback-speed selector (0.75×, 1×, 1.25×, 1.5×, 2×).

The frontend maps the bounded backend failure contract into localized UI, including `tts_engine_not_configured`, `tts_language_unsupported`, `tts_generation_failed` and public-Idea 404. Unsupported content languages do not issue an audio request. Object URLs and in-flight requests are cleaned up on replacement/unmount.

No voice/model selector is exposed because voice/model choice remains intentionally server-controlled.

## Piper placeholder

Piper remains the intended local-engine candidate, but this checkpoint deliberately does not install it.

No:

- `piper-tts` dependency;
- Piper binary;
- ONNX voice model;
- generated sample WAV;
- voice configuration

is committed or required by the application today.

A later engine task only needs to implement the existing `TTSEngine` interface and configure `TTS_ENGINE_CLASS`.

## Browser speechSynthesis fallback

Browser `speechSynthesis` remains a possible fallback for devices where server-generated audio is unavailable.

It is not the primary backend path because installed voices and Persian quality vary by device/browser.

No frontend fallback implementation is included here.

## Verification

Focused TTS backend tests:

~~~text
9 / 9 PASS
~~~

They verify:

- explicit unconfigured-engine 503;
- published Idea WAV streaming with a fake engine;
- Draft/Hidden/Withdrawn isolation;
- Persian normalization without stored-text mutation;
- English/Persian engine language input;
- unsupported-language rejection;
- cache reuse;
- cache invalidation on Idea update;
- client inability to inject model/voice/output paths;
- invalid engine audio rejection.

Full backend after this checkpoint:

~~~text
449 / 449 PASS
~~~

Also verified:

- Django system check: PASS;
- migration drift: none;
- pip dependency check: clean;
- git diff check: clean;
- no Piper runtime in the project environment;
- no ONNX/audio binaries in the repository.

## Remaining TTS work

Still required later:

1. choose/install the actual local engine;
2. add the concrete engine adapter;
3. select and test Persian/English voices;
4. collect real synthesis latency/audio-duration/file-size evidence;
5. perform human listening review;
6. decide production cache retention/cleanup;
7. test successful real-audio playback with the selected engine across target browsers/devices;
8. test older Android/iOS/browser compatibility and decide whether device `speechSynthesis` fallback is justified.

The final TTS product feature is not complete at this checkpoint.
