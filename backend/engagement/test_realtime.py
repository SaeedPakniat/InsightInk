from unittest.mock import patch

from asgiref.sync import async_to_sync, sync_to_async
from channels.testing import WebsocketCommunicator
from django.conf import settings
from django.db import transaction
from django.test import TransactionTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from accounts.models import User
from config.asgi import application
from content.models import Idea, Source
from creators.models import CreatorProfile

from .models import SavedIdea
from .services import save_idea


TEST_CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels.layers.InMemoryChannelLayer",
    }
}


@override_settings(
    ALLOWED_HOSTS=["localhost", "testserver"],
    CHANNEL_LAYERS=TEST_CHANNEL_LAYERS,
)
class SavedIdeaRealtimeTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.user = User.objects.create_user(
            email="save-rt-reader@example.com",
            display_name="Save Realtime Reader",
        )
        self.other_user = User.objects.create_user(
            email="save-rt-other@example.com",
            display_name="Save Realtime Other",
        )
        creator_user = User.objects.create_user(
            email="save-rt-creator@example.com",
            display_name="Save Realtime Creator",
        )
        self.creator = CreatorProfile.objects.create(user=creator_user)
        self.source = Source.objects.create(
            type=Source.SourceType.BOOK,
            title="Save realtime source",
            language="en",
        )
        self.published = self.create_idea(
            title="Save realtime published",
            status=Idea.IdeaStatus.PUBLISHED,
        )
        self.draft = self.create_idea(
            title="Save realtime draft",
            status=Idea.IdeaStatus.DRAFT,
        )
        self.hidden = self.create_idea(
            title="Save realtime hidden",
            status=Idea.IdeaStatus.HIDDEN,
        )
        self.withdrawn = self.create_idea(
            title="Save realtime withdrawn",
            status=Idea.IdeaStatus.WITHDRAWN,
        )

        self.csrf_url = reverse("api:accounts:csrf")
        self.save_url = reverse(
            "api:engagement:idea-save",
            args=[self.published.id],
        )
        self.library_url = reverse("api:library:saved")
        self.viewer_url = reverse("api:engagement:me-engagement")

        self.user_headers = self.websocket_headers(self.user)
        self.user_second_session_headers = self.websocket_headers(self.user)
        self.other_headers = self.websocket_headers(self.other_user)
        self.anonymous_headers = self.websocket_headers()

    def create_idea(self, *, title, status):
        return Idea.objects.create(
            creator=self.creator,
            source=self.source,
            language="en",
            title=title,
            body="Save realtime body",
            estimated_read_seconds=60,
            status=status,
        )

    def websocket_headers(self, user=None):
        headers = [
            (b"host", b"testserver"),
            (b"origin", b"http://testserver"),
        ]
        if user is None:
            return headers

        client = APIClient()
        client.force_login(user)
        session_value = client.cookies[
            settings.SESSION_COOKIE_NAME
        ].value
        headers.append(
            (
                b"cookie",
                (
                    f"{settings.SESSION_COOKIE_NAME}="
                    f"{session_value}"
                ).encode(),
            )
        )
        return headers

    def api_request(self, user, method, url):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(user)
        csrf_response = client.get(self.csrf_url)
        self.assertEqual(csrf_response.status_code, 200)
        token = csrf_response.json()["csrfToken"]
        return getattr(client, method)(
            url,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

    def api_get(self, user, url):
        client = APIClient()
        client.force_login(user)
        return client.get(url)

    async def connect(self, headers):
        communicator = WebsocketCommunicator(
            application,
            "/ws/messaging/",
            headers=headers,
        )
        connected, detail = await communicator.connect()
        self.assertTrue(connected, detail)
        initial = await communicator.receive_json_from()
        self.assertEqual(
            initial,
            {
                "type": "sync.required",
                "reason": "connected",
            },
        )
        return communicator

    def expected_event(self, *, saved):
        return {
            "type": "library.save.changed",
            "idea_id": self.published.id,
            "saved": saved,
        }

    def test_save_emits_exact_event_to_all_same_account_sessions_only(self):
        async def scenario():
            first = await self.connect(self.user_headers)
            second = await self.connect(self.user_second_session_headers)
            unrelated = await self.connect(self.other_headers)
            try:
                response = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(
                    self.user,
                    "put",
                    self.save_url,
                )
                self.assertEqual(response.status_code, 204)

                expected = self.expected_event(saved=True)
                first_event = await first.receive_json_from()
                second_event = await second.receive_json_from()

                self.assertEqual(first_event, expected)
                self.assertEqual(second_event, expected)
                self.assertEqual(
                    set(first_event),
                    {"type", "idea_id", "saved"},
                )
                self.assertTrue(
                    await unrelated.receive_nothing(timeout=0.05)
                )

                exists = await sync_to_async(
                    SavedIdea.objects.filter(
                        user=self.user,
                        idea=self.published,
                    ).exists,
                    thread_sensitive=True,
                )()
                self.assertTrue(exists)
            finally:
                await first.disconnect()
                await second.disconnect()
                await unrelated.disconnect()

        async_to_sync(scenario)()

    def test_unsave_emits_saved_false_after_actual_deletion(self):
        SavedIdea.objects.create(user=self.user, idea=self.published)

        async def scenario():
            socket = await self.connect(self.user_headers)
            try:
                response = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(
                    self.user,
                    "delete",
                    self.save_url,
                )
                self.assertEqual(response.status_code, 204)
                self.assertEqual(
                    await socket.receive_json_from(),
                    self.expected_event(saved=False),
                )
                exists = await sync_to_async(
                    SavedIdea.objects.filter(
                        user=self.user,
                        idea=self.published,
                    ).exists,
                    thread_sensitive=True,
                )()
                self.assertFalse(exists)
            finally:
                await socket.disconnect()

        async_to_sync(scenario)()

    def test_repeated_put_does_not_emit_duplicate_change_event(self):
        async def scenario():
            socket = await self.connect(self.user_headers)
            try:
                first = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(self.user, "put", self.save_url)
                self.assertEqual(first.status_code, 204)
                self.assertEqual(
                    await socket.receive_json_from(),
                    self.expected_event(saved=True),
                )

                second = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(self.user, "put", self.save_url)
                self.assertEqual(second.status_code, 204)
                self.assertTrue(
                    await socket.receive_nothing(timeout=0.05)
                )
            finally:
                await socket.disconnect()

        async_to_sync(scenario)()

    def test_repeated_delete_does_not_emit_duplicate_change_event(self):
        SavedIdea.objects.create(user=self.user, idea=self.published)

        async def scenario():
            socket = await self.connect(self.user_headers)
            try:
                first = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(self.user, "delete", self.save_url)
                self.assertEqual(first.status_code, 204)
                self.assertEqual(
                    await socket.receive_json_from(),
                    self.expected_event(saved=False),
                )

                second = await sync_to_async(
                    self.api_request,
                    thread_sensitive=True,
                )(self.user, "delete", self.save_url)
                self.assertEqual(second.status_code, 204)
                self.assertTrue(
                    await socket.receive_nothing(timeout=0.05)
                )
            finally:
                await socket.disconnect()

        async_to_sync(scenario)()

    def test_event_is_scheduled_only_after_outer_transaction_commit(self):
        with patch(
            "engagement.realtime.publish_user_event"
        ) as publisher:
            with transaction.atomic():
                saved_idea, created = save_idea(
                    user=self.user,
                    idea=self.published,
                )
                self.assertTrue(created)
                self.assertIsNotNone(saved_idea.id)
                publisher.assert_not_called()

            publisher.assert_called_once_with(
                (self.user.id,),
                self.expected_event(saved=True),
            )

    def test_rollback_removes_save_and_emits_no_event(self):
        with patch(
            "engagement.realtime.publish_user_event"
        ) as publisher:
            with self.assertRaises(RuntimeError):
                with transaction.atomic():
                    save_idea(
                        user=self.user,
                        idea=self.published,
                    )
                    raise RuntimeError("rollback save")

            publisher.assert_not_called()
            self.assertFalse(
                SavedIdea.objects.filter(
                    user=self.user,
                    idea=self.published,
                ).exists()
            )

    def test_redis_failure_preserves_save_library_and_viewer_truth(self):
        with patch(
            "messaging.realtime.get_channel_layer",
            side_effect=ConnectionError("Redis unavailable"),
        ):
            response = self.api_request(
                self.user,
                "put",
                self.save_url,
            )

        self.assertEqual(response.status_code, 204)
        self.assertTrue(
            SavedIdea.objects.filter(
                user=self.user,
                idea=self.published,
            ).exists()
        )

        library = self.api_get(self.user, self.library_url)
        self.assertEqual(library.status_code, 200)
        self.assertEqual(
            [item["idea"]["id"] for item in library.json()],
            [self.published.id],
        )

        viewer = self.api_get(
            self.user,
            f"{self.viewer_url}?idea_ids={self.published.id}",
        )
        self.assertEqual(viewer.status_code, 200)
        self.assertEqual(
            viewer.json()["items"],
            [
                {
                    "idea_id": self.published.id,
                    "sparked": False,
                    "saved": True,
                }
            ],
        )

        with patch(
            "messaging.realtime.get_channel_layer",
            side_effect=ConnectionError("Redis unavailable"),
        ):
            deleted = self.api_request(
                self.user,
                "delete",
                self.save_url,
            )

        self.assertEqual(deleted.status_code, 204)
        self.assertFalse(
            SavedIdea.objects.filter(
                user=self.user,
                idea=self.published,
            ).exists()
        )
        self.assertEqual(
            self.api_get(self.user, self.library_url).json(),
            [],
        )
        viewer_after = self.api_get(
            self.user,
            f"{self.viewer_url}?idea_ids={self.published.id}",
        )
        self.assertEqual(
            viewer_after.json()["items"][0]["saved"],
            False,
        )

    def test_save_rest_authentication_and_csrf_behavior_is_unchanged(self):
        anonymous = APIClient(enforce_csrf_checks=True)
        response = anonymous.put(self.save_url, format="json")
        self.assertEqual(response.status_code, 403)

        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        no_csrf = client.put(self.save_url, format="json")
        self.assertEqual(no_csrf.status_code, 403)

        with_csrf = self.api_request(
            self.user,
            "put",
            self.save_url,
        )
        self.assertEqual(with_csrf.status_code, 204)

    def test_nonpublic_idea_save_and_unsave_behavior_is_unchanged(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        csrf_response = client.get(self.csrf_url)
        token = csrf_response.json()["csrfToken"]

        with patch(
            "engagement.realtime.publish_user_event"
        ) as publisher:
            for idea in (self.draft, self.hidden, self.withdrawn):
                with self.subTest(status=idea.status, method="put"):
                    response = client.put(
                        reverse(
                            "api:engagement:idea-save",
                            args=[idea.id],
                        ),
                        format="json",
                        HTTP_X_CSRFTOKEN=token,
                    )
                    self.assertEqual(response.status_code, 404)

                SavedIdea.objects.create(user=self.user, idea=idea)
                with self.subTest(status=idea.status, method="delete"):
                    response = client.delete(
                        reverse(
                            "api:engagement:idea-save",
                            args=[idea.id],
                        ),
                        HTTP_X_CSRFTOKEN=token,
                    )
                    self.assertEqual(response.status_code, 404)
                    self.assertTrue(
                        SavedIdea.objects.filter(
                            user=self.user,
                            idea=idea,
                        ).exists()
                    )

            publisher.assert_not_called()

    def test_anonymous_socket_rejected_and_reconnect_keeps_sync_required(self):
        async def scenario():
            anonymous = WebsocketCommunicator(
                application,
                "/ws/messaging/",
                headers=self.anonymous_headers,
            )
            connected, _close_code = await anonymous.connect()
            self.assertFalse(connected)

            first = await self.connect(self.user_headers)
            await first.disconnect()

            second = await self.connect(self.user_headers)
            try:
                self.assertTrue(
                    await second.receive_nothing(timeout=0.05)
                )
            finally:
                await second.disconnect()

        async_to_sync(scenario)()
