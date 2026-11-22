import io
import tempfile
import wave
from datetime import timedelta
from pathlib import Path

from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from content.models import Idea, Source
from creators.models import CreatorProfile

from .services import get_tts_engine, normalize_tts_text


def make_test_wav():
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(22050)
        wav_file.writeframes(b"\x00\x00" * 220)
    return buffer.getvalue()


class FakeTTSEngine:
    cache_namespace = "fake-v1"
    calls = []

    def synthesize(self, *, text, language):
        self.__class__.calls.append(
            {
                "text": text,
                "language": language,
            }
        )
        return make_test_wav()


class InvalidAudioEngine:
    cache_namespace = "invalid-v1"

    def synthesize(self, *, text, language):
        return b"not-a-wav"


class TTSBackendIntegrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.cache_dir = tempfile.TemporaryDirectory()
        self.user = User.objects.create_user(
            email="tts-creator@example.com",
            display_name="TTS Creator",
        )
        self.creator = CreatorProfile.objects.create(user=self.user)
        self.source = Source.objects.create(
            type=Source.SourceType.BOOK,
            title="TTS Source",
            language="en",
        )
        self.english = self.create_idea(
            title="A useful idea",
            body="Small habits can compound into meaningful long-term change.",
            language="en",
            status=Idea.IdeaStatus.PUBLISHED,
        )
        self.persian = self.create_idea(
            title="یادگیری",
            body="كتاب خوب و مطالعه منظم مي‌تواند به حفظ بهتر اطلاعات کمک کند.",
            language="fa",
            status=Idea.IdeaStatus.PUBLISHED,
        )
        self.draft = self.create_idea(
            title="Draft audio",
            body="This should not be exposed.",
            language="en",
            status=Idea.IdeaStatus.DRAFT,
        )
        self.hidden = self.create_idea(
            title="Hidden audio",
            body="This should not be exposed.",
            language="en",
            status=Idea.IdeaStatus.HIDDEN,
        )
        self.withdrawn = self.create_idea(
            title="Withdrawn audio",
            body="This should not be exposed.",
            language="en",
            status=Idea.IdeaStatus.WITHDRAWN,
        )
        FakeTTSEngine.calls = []
        get_tts_engine.cache_clear()

    def tearDown(self):
        get_tts_engine.cache_clear()
        self.cache_dir.cleanup()

    def create_idea(self, *, title, body, language, status):
        return Idea.objects.create(
            creator=self.creator,
            source=self.source,
            language=language,
            title=title,
            body=body,
            estimated_read_seconds=60,
            status=status,
        )

    def audio_url(self, idea):
        return reverse("api:tts:idea-audio", args=[idea.id])

    def engine_settings(self, engine_class):
        return override_settings(
            TTS_ENGINE_CLASS=engine_class,
            TTS_CACHE_ROOT=self.cache_dir.name,
        )

    def response_bytes(self, response):
        return b"".join(response.streaming_content)

    def test_default_placeholder_returns_explicit_503(self):
        with override_settings(TTS_CACHE_ROOT=self.cache_dir.name):
            get_tts_engine.cache_clear()
            response = self.client.get(self.audio_url(self.english))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(
            response.json(),
            {
                "detail": (
                    "Text-to-speech engine is not configured on this server."
                ),
                "code": "tts_engine_not_configured",
            },
        )
        self.assertFalse(any(Path(self.cache_dir.name).iterdir()))

    def test_published_idea_can_stream_server_generated_wav(self):
        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            response = self.client.get(self.audio_url(self.english))

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "audio/wav")
        self.assertIn(
            f'filename="idea-{self.english.id}.wav"',
            response["Content-Disposition"],
        )
        audio = self.response_bytes(response)
        self.assertEqual(audio[:4], b"RIFF")
        self.assertEqual(audio[8:12], b"WAVE")
        self.assertEqual(
            FakeTTSEngine.calls,
            [
                {
                    "text": (
                        "A useful idea. Small habits can compound into "
                        "meaningful long-term change."
                    ),
                    "language": "en",
                }
            ],
        )

    def test_persian_text_is_lightly_normalized_without_mutating_idea(self):
        original_body = self.persian.body

        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            response = self.client.get(self.audio_url(self.persian))

        self.assertEqual(response.status_code, 200)
        self.response_bytes(response)
        self.assertEqual(
            FakeTTSEngine.calls[0]["text"],
            "یادگیری. کتاب خوب و مطالعه منظم می‌تواند به حفظ بهتر اطلاعات کمک کند.",
        )
        self.assertEqual(FakeTTSEngine.calls[0]["language"], "fa")

        self.persian.refresh_from_db()
        self.assertEqual(self.persian.body, original_body)

    def test_normalization_is_bounded_and_deterministic(self):
        self.assertEqual(
            normalize_tts_text(
                "  كتاب\n  و   ميان  ",
                language="fa",
            ),
            "کتاب و میان",
        )
        self.assertEqual(
            normalize_tts_text(
                "  Keep\n punctuation,   please! ",
                language="en",
            ),
            "Keep punctuation, please!",
        )

    def test_nonpublic_ideas_return_404_before_engine_invocation(self):
        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            for idea in (self.draft, self.hidden, self.withdrawn):
                with self.subTest(status=idea.status):
                    response = self.client.get(self.audio_url(idea))
                    self.assertEqual(response.status_code, 404)

        self.assertEqual(FakeTTSEngine.calls, [])

    def test_unsupported_language_is_rejected_without_engine_call(self):
        unsupported = self.create_idea(
            title="French",
            body="Texte non pris en charge.",
            language="fr",
            status=Idea.IdeaStatus.PUBLISHED,
        )

        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            response = self.client.get(self.audio_url(unsupported))

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["code"], "tts_language_unsupported")
        self.assertEqual(FakeTTSEngine.calls, [])

    def test_cache_avoids_repeat_synthesis_and_idea_update_invalidates_it(self):
        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            first = self.client.get(self.audio_url(self.english))
            self.response_bytes(first)
            second = self.client.get(self.audio_url(self.english))
            self.response_bytes(second)

            self.assertEqual(len(FakeTTSEngine.calls), 1)
            self.assertEqual(
                len(list(Path(self.cache_dir.name).glob("*.wav"))),
                1,
            )

            Idea.objects.filter(pk=self.english.pk).update(
                body="Updated body.",
                updated_at=timezone.now() + timedelta(seconds=1),
            )
            self.english.refresh_from_db()

            third = self.client.get(self.audio_url(self.english))
            self.response_bytes(third)

        self.assertEqual(len(FakeTTSEngine.calls), 2)
        self.assertEqual(
            FakeTTSEngine.calls[-1]["text"],
            "A useful idea. Updated body.",
        )
        self.assertEqual(
            len(list(Path(self.cache_dir.name).glob("*.wav"))),
            2,
        )

    def test_client_cannot_supply_model_voice_or_output_path(self):
        with self.engine_settings("tts.tests.FakeTTSEngine"):
            get_tts_engine.cache_clear()
            response = self.client.get(
                self.audio_url(self.english),
                {
                    "voice": "/tmp/untrusted.onnx",
                    "model": "../../secret",
                    "output": "/tmp/owned.wav",
                },
            )
            self.response_bytes(response)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(FakeTTSEngine.calls), 1)
        self.assertEqual(
            set(FakeTTSEngine.calls[0]),
            {"text", "language"},
        )

    def test_invalid_engine_audio_returns_bounded_failure_without_cache(self):
        with self.engine_settings("tts.tests.InvalidAudioEngine"):
            get_tts_engine.cache_clear()
            response = self.client.get(self.audio_url(self.english))

        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["code"], "tts_generation_failed")
        self.assertEqual(
            list(Path(self.cache_dir.name).glob("*.wav")),
            [],
        )
