from typing import Protocol

from .exceptions import TTSNotConfigured


class TTSEngine(Protocol):
    cache_namespace: str

    def synthesize(self, *, text: str, language: str) -> bytes:
        """Return a complete WAV file as bytes."""


class UnconfiguredTTSEngine:
    cache_namespace = "unconfigured"

    def synthesize(self, *, text: str, language: str) -> bytes:
        raise TTSNotConfigured(
            "Text-to-speech engine is not configured on this server."
        )
