class TTSNotConfigured(Exception):
    """Raised when no concrete local TTS engine has been configured."""


class TTSUnsupportedLanguage(Exception):
    """Raised when the selected engine contract does not support an Idea language."""


class TTSEngineError(Exception):
    """Raised when a configured TTS engine cannot produce valid audio."""
