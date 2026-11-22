from django.urls import path

from .views import IdeaAudioView


app_name = "tts"

urlpatterns = [
    path(
        "ideas/<int:idea_id>/audio/",
        IdeaAudioView.as_view(),
        name="idea-audio",
    ),
]
