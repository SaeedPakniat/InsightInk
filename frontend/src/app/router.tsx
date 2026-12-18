import { lazy, type ComponentType } from 'react'
import { createBrowserRouter } from 'react-router-dom'

import { AnonymousOnly, RequireAuth, RequireModerator } from '../features/auth/RouteGuards'
import { RootLayout } from '../layouts/RootLayout'

function lazyPage(load: () => Promise<ComponentType>) {
  return lazy(async () => ({ default: await load() }))
}

const LandingPage = lazyPage(() =>
  import('../features/home/LandingPage').then((module) => module.LandingPage),
)
const IdeaDetailPage = lazyPage(() =>
  import('../features/ideas/detail/IdeaDetailPage').then((module) => module.IdeaDetailPage),
)
const SearchPage = lazyPage(() =>
  import('../features/search/SearchPage').then((module) => module.SearchPage),
)
const CreatorProfilePage = lazyPage(() =>
  import('../features/creators/CreatorProfilePage').then((module) => module.CreatorProfilePage),
)
const CreatorDirectoryPage = lazyPage(() =>
  import('../features/creators/CreatorDirectoryPage').then((module) => module.CreatorDirectoryPage),
)
const LoginPage = lazyPage(() =>
  import('../features/auth/LoginPage').then((module) => module.LoginPage),
)
const RegisterPage = lazyPage(() =>
  import('../features/auth/RegisterPage').then((module) => module.RegisterPage),
)
const AuthenticatedHomePage = lazyPage(() =>
  import('../features/home/AuthenticatedHomePage').then((module) => module.AuthenticatedHomePage),
)
const LatestFeedPage = lazyPage(() =>
  import('../features/feed/LatestFeedPage').then((module) => module.LatestFeedPage),
)
const SavedLibraryPage = lazyPage(() =>
  import('../features/library/SavedLibraryPage').then((module) => module.SavedLibraryPage),
)
const MessagingPage = lazyPage(() =>
  import('../features/messaging/MessagingPage').then((module) => module.MessagingPage),
)
const NotificationsPage = lazyPage(() =>
  import('../features/notifications/NotificationsPage').then((module) => module.NotificationsPage),
)
const AccountPage = lazyPage(() =>
  import('../features/account/AccountPage').then((module) => module.AccountPage),
)
const InterestsOnboardingPage = lazyPage(() =>
  import('../features/onboarding/InterestsOnboardingPage').then(
    (module) => module.InterestsOnboardingPage,
  ),
)
const ContentLanguagesPage = lazyPage(() =>
  import('../features/onboarding/languages/ContentLanguagesPage').then(
    (module) => module.ContentLanguagesPage,
  ),
)
const CreatorStudioPage = lazyPage(() =>
  import('../features/studio/CreatorStudioPage').then((module) => module.CreatorStudioPage),
)
const StudioIdeaEditorPage = lazyPage(() =>
  import('../features/studio/StudioIdeaEditorPage').then((module) => module.StudioIdeaEditorPage),
)
const ModerationQueuePage = lazyPage(() =>
  import('../features/moderation/ModerationQueuePage').then((module) => module.ModerationQueuePage),
)
const HiddenIdeasPage = lazyPage(() =>
  import('../features/moderation/HiddenIdeasPage').then((module) => module.HiddenIdeasPage),
)
const ModerationReportPage = lazyPage(() =>
  import('../features/moderation/ModerationReportPage').then(
    (module) => module.ModerationReportPage,
  ),
)
const NotFoundPage = lazyPage(() =>
  import('../features/home/NotFoundPage').then((module) => module.NotFoundPage),
)

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <LandingPage /> },
      { path: 'ideas/:ideaId', element: <IdeaDetailPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'creators', element: <CreatorDirectoryPage /> },
      { path: 'creators/:creatorId', element: <CreatorProfilePage /> },
      {
        element: <AnonymousOnly />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          { path: 'app', element: <AuthenticatedHomePage /> },
          { path: 'explore', element: <LatestFeedPage /> },
          { path: 'library', element: <SavedLibraryPage /> },
          { path: 'messages', element: <MessagingPage /> },
          { path: 'messages/:conversationId', element: <MessagingPage /> },
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'account', element: <AccountPage /> },
          { path: 'onboarding/interests', element: <InterestsOnboardingPage /> },
          { path: 'onboarding/languages', element: <ContentLanguagesPage /> },
          { path: 'studio', element: <CreatorStudioPage /> },
          { path: 'studio/ideas/new', element: <StudioIdeaEditorPage /> },
          {
            path: 'studio/ideas/:ideaId/edit',
            element: <StudioIdeaEditorPage />,
          },
        ],
      },
      {
        element: <RequireModerator />,
        children: [
          { path: 'moderation', element: <ModerationQueuePage /> },
          { path: 'moderation/ideas', element: <HiddenIdeasPage /> },
          {
            path: 'moderation/reports/:reportId',
            element: <ModerationReportPage />,
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
