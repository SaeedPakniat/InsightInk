import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getCreators } from '../../api/creators'
import type { CreatorPublic } from '../../api/types'
import { changeUiLanguage } from '../../i18n'
import { CreatorDirectoryPage } from './CreatorDirectoryPage'

vi.mock('../../api/creators', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../api/creators')>()
  return {
    ...original,
    getCreators: vi.fn(),
  }
})

const creators: CreatorPublic[] = [
  {
    id: 2,
    display_name: 'Maya Chen',
    bio_fa: 'زندگی‌نامه فارسی',
    bio_en: 'English public bio',
    avatar: null,
    is_verified: true,
    follower_count: 12,
    spark_count: 34,
    idea_count: 5,
  },
  {
    id: 4,
    display_name: 'علی رضایی',
    bio_fa: 'درباره سازنده',
    bio_en: '',
    avatar: null,
    is_verified: false,
    follower_count: 3,
    spark_count: 7,
    idea_count: 2,
  },
]

function renderDirectory() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CreatorDirectoryPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('CreatorDirectoryPage', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await changeUiLanguage('en')
  })

  afterEach(() => cleanup())

  it('renders safe public Creator data and profile destinations in backend order', async () => {
    vi.mocked(getCreators).mockResolvedValue(creators)

    renderDirectory()

    expect(await screen.findByRole('heading', { name: 'Browse Creators' })).toBeInTheDocument()
    await screen.findByText('English public bio')
    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings.map((item) => item.textContent)).toEqual(['Maya Chen', 'علی رضایی'])
    expect(screen.getByText('English public bio')).toHaveAttribute('lang', 'en')
    expect(screen.getByText('درباره سازنده')).toHaveAttribute('lang', 'fa')
    expect(screen.getByText('Verified creator')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View Maya Chen' })).toHaveAttribute(
      'href',
      '/creators/2',
    )
    expect(screen.getByRole('link', { name: 'View علی رضایی' })).toHaveAttribute(
      'href',
      '/creators/4',
    )
    expect(screen.queryByText(/@example/)).not.toBeInTheDocument()
  })

  it('renders a localized empty state', async () => {
    vi.mocked(getCreators).mockResolvedValue([])

    renderDirectory()

    expect(await screen.findByText('No Creator profiles yet')).toBeInTheDocument()
  })

  it('surfaces a retryable load failure', async () => {
    vi.mocked(getCreators)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(creators)
    const user = userEvent.setup()

    renderDirectory()

    expect(await screen.findByText('Creators could not be loaded')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Maya Chen')).toBeInTheDocument()
  })

  it('uses Persian UI copy and Persian-first bio fallback under RTL', async () => {
    await changeUiLanguage('fa')
    vi.mocked(getCreators).mockResolvedValue(creators)

    renderDirectory()

    expect(await screen.findByRole('heading', { name: 'مرور سازندگان' })).toBeInTheDocument()
    const persianBio = await screen.findByText('زندگی‌نامه فارسی')
    expect(document.documentElement.dir).toBe('rtl')
    expect(persianBio).toHaveAttribute('dir', 'rtl')
  })
})
