from django.db import transaction

from messaging.realtime import publish_user_event


def schedule_saved_idea_changed(*, user_id, idea_id, saved):
    payload = {
        "type": "library.save.changed",
        "idea_id": idea_id,
        "saved": saved,
    }
    transaction.on_commit(
        lambda: publish_user_event((user_id,), payload)
    )
