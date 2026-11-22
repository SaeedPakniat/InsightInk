from django.db import transaction

from notifications.services import create_comment_received_notification

from .models import Comment, SavedIdea
from .realtime import schedule_saved_idea_changed


@transaction.atomic
def save_idea(*, user, idea):
    saved_idea, created = SavedIdea.objects.get_or_create(
        user=user,
        idea=idea,
    )
    if created:
        schedule_saved_idea_changed(
            user_id=user.id,
            idea_id=idea.id,
            saved=True,
        )
    return saved_idea, created


@transaction.atomic
def unsave_idea(*, user, idea):
    deleted_count, _ = SavedIdea.objects.filter(
        user=user,
        idea=idea,
    ).delete()
    removed = deleted_count > 0
    if removed:
        schedule_saved_idea_changed(
            user_id=user.id,
            idea_id=idea.id,
            saved=False,
        )
    return removed


@transaction.atomic
def create_comment(*, author, idea, body):
    comment = Comment.objects.create(
        author=author,
        idea=idea,
        body=body,
        status=Comment.CommentStatus.VISIBLE,
    )
    create_comment_received_notification(comment=comment)
    return comment
