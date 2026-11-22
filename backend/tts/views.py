from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from content.selectors import public_idea_queryset

from .exceptions import (
    TTSEngineError,
    TTSNotConfigured,
    TTSUnsupportedLanguage,
)
from .services import synthesize_idea_audio


class IdeaAudioView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, idea_id):
        idea = get_object_or_404(
            public_idea_queryset(),
            pk=idea_id,
        )

        try:
            audio_path = synthesize_idea_audio(idea=idea)
        except TTSNotConfigured as exc:
            return Response(
                {
                    "detail": str(exc),
                    "code": "tts_engine_not_configured",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except TTSUnsupportedLanguage as exc:
            return Response(
                {
                    "detail": str(exc),
                    "code": "tts_language_unsupported",
                },
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )
        except TTSEngineError:
            return Response(
                {
                    "detail": "Text-to-speech generation failed.",
                    "code": "tts_generation_failed",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        return FileResponse(
            audio_path.open("rb"),
            content_type="audio/wav",
            as_attachment=False,
            filename=f"idea-{idea.id}.wav",
        )
