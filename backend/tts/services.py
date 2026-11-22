import hashlib
import re
import tempfile
import unicodedata
from functools import lru_cache
from pathlib import Path

from django.conf import settings
from django.utils.module_loading import import_string

from .exceptions import TTSEngineError, TTSUnsupportedLanguage


SUPPORTED_TTS_LANGUAGES = frozenset({"fa", "en"})
TTS_CACHE_SCHEMA_VERSION = "v1"
_PERSIAN_CHARACTER_TRANSLATION = str.maketrans(
    {
        "ي": "ی",
        "ك": "ک",
    }
)
_WHITESPACE_RE = re.compile(r"\s+")


@lru_cache(maxsize=1)
def get_tts_engine():
    engine_class = import_string(settings.TTS_ENGINE_CLASS)
    return engine_class()


def normalize_tts_text(text: str, *, language: str) -> str:
    normalized = unicodedata.normalize("NFC", text)
    if language == "fa":
        normalized = normalized.translate(_PERSIAN_CHARACTER_TRANSLATION)
    return _WHITESPACE_RE.sub(" ", normalized).strip()


def idea_tts_text(idea) -> str:
    title = normalize_tts_text(idea.title, language=idea.language)
    body = normalize_tts_text(idea.body, language=idea.language)
    if not title:
        return body
    if not body:
        return title

    separator = " " if title.endswith((".", "!", "?", "؟")) else ". "
    return f"{title}{separator}{body}"


def _cache_path(*, idea, engine) -> Path:
    cache_identity = "|".join(
        (
            TTS_CACHE_SCHEMA_VERSION,
            str(idea.pk),
            idea.updated_at.isoformat(),
            idea.language,
            str(engine.cache_namespace),
        )
    )
    digest = hashlib.sha256(cache_identity.encode("utf-8")).hexdigest()
    return Path(settings.TTS_CACHE_ROOT) / f"{digest}.wav"


def _is_wav(audio: bytes) -> bool:
    return (
        len(audio) >= 12
        and audio[:4] == b"RIFF"
        and audio[8:12] == b"WAVE"
    )


def synthesize_idea_audio(*, idea) -> Path:
    if idea.language not in SUPPORTED_TTS_LANGUAGES:
        raise TTSUnsupportedLanguage(
            f"Text-to-speech is not configured for language '{idea.language}'."
        )

    engine = get_tts_engine()
    cache_path = _cache_path(idea=idea, engine=engine)
    if cache_path.is_file():
        return cache_path

    audio = engine.synthesize(
        text=idea_tts_text(idea),
        language=idea.language,
    )
    if not isinstance(audio, bytes) or not _is_wav(audio):
        raise TTSEngineError("The TTS engine did not return a valid WAV file.")

    cache_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile(
            dir=cache_path.parent,
            prefix=f"{cache_path.name}.",
            suffix=".tmp",
            delete=False,
        ) as temporary_file:
            temporary_file.write(audio)
            temporary_path = Path(temporary_file.name)
        temporary_path.replace(cache_path)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)

    return cache_path
