import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../api/client'
import { fetchIdeaAudio } from '../../../api/tts'
import { changeUiLanguage } from '../../../i18n'
import { IdeaAudioPlayer } from './IdeaAudioPlayer'

vi.mock('../../../api/tts', () => ({
  fetchIdeaAudio: vi.fn(),
}))

const createObjectURL = vi.fn(() => 'blob:idea-audio')
const revokeObjectURL = vi.fn()

describe('IdeaAudioPlayer', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURL,
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURL,
    })
    await changeUiLanguage('en')
  })

  afterEach(() => {
    cleanup()
  })

  it('loads WAV only after user intent and exposes native playback plus speed control', async () => {
    vi.mocked(fetchIdeaAudio).mockResolvedValue(new Blob(['RIFF....WAVE'], { type: 'audio/wav' }))
    const user = userEvent.setup()

    render(<IdeaAudioPlayer ideaId={40} language="en" />)

    expect(fetchIdeaAudio).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Prepare audio' }))

    const audio = await screen.findByLabelText('Audio for this Idea')
    expect(fetchIdeaAudio).toHaveBeenCalledWith(40, expect.any(AbortSignal))
    expect(audio).toHaveAttribute('controls')
    expect(audio).toHaveAttribute('src', 'blob:idea-audio')

    await user.selectOptions(screen.getByLabelText('Playback speed'), '1.5')
    expect((audio as HTMLAudioElement).playbackRate).toBe(1.5)
  })

  it('shows the explicit unconfigured-engine state and allows retry', async () => {
    vi.mocked(fetchIdeaAudio)
      .mockRejectedValueOnce(
        new ApiError(503, {
          detail: 'Not configured.',
          code: 'tts_engine_not_configured',
        }),
      )
      .mockResolvedValueOnce(new Blob(['RIFF....WAVE'], { type: 'audio/wav' }))

    const user = userEvent.setup()
    render(<IdeaAudioPlayer ideaId={40} language="fa" />)

    await user.click(screen.getByRole('button', { name: 'Prepare audio' }))
    expect(
      await screen.findByText('Audio is not configured on this server yet.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Audio for this Idea')).toBeInTheDocument()
    expect(fetchIdeaAudio).toHaveBeenCalledTimes(2)
  })

  it('does not request unsupported Idea languages', async () => {
    render(<IdeaAudioPlayer ideaId={40} language="fr" />)

    expect(screen.getByText('Audio is not available for this Idea language.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prepare audio' })).not.toBeInTheDocument()
    expect(fetchIdeaAudio).not.toHaveBeenCalled()
  })

  it('maps bounded generation and visibility failures to useful UI messages', async () => {
    const user = userEvent.setup()
    vi.mocked(fetchIdeaAudio).mockRejectedValueOnce(
      new ApiError(503, {
        detail: 'Failed.',
        code: 'tts_generation_failed',
      }),
    )

    const first = render(<IdeaAudioPlayer ideaId={40} language="en" />)
    await user.click(screen.getByRole('button', { name: 'Prepare audio' }))
    expect(
      await screen.findByText('Audio could not be generated right now. Try again.'),
    ).toBeInTheDocument()
    first.unmount()

    vi.mocked(fetchIdeaAudio).mockRejectedValueOnce(new ApiError(404, { detail: 'Not found.' }))
    render(<IdeaAudioPlayer ideaId={41} language="en" />)
    await user.click(screen.getByRole('button', { name: 'Prepare audio' }))
    expect(
      await screen.findByText('Audio is unavailable because this Idea is no longer public.'),
    ).toBeInTheDocument()
  })

  it('releases the browser object URL when the player unmounts', async () => {
    vi.mocked(fetchIdeaAudio).mockResolvedValue(new Blob(['RIFF....WAVE'], { type: 'audio/wav' }))
    const user = userEvent.setup()

    const view = render(<IdeaAudioPlayer ideaId={40} language="en" />)
    await user.click(screen.getByRole('button', { name: 'Prepare audio' }))
    await screen.findByLabelText('Audio for this Idea')

    view.unmount()

    await waitFor(() => expect(revokeObjectURL).toHaveBeenCalledWith('blob:idea-audio'))
  })
})
