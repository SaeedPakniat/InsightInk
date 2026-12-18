import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchIdeaAudio } from './tts'

describe('TTS API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('loads public Idea WAV from the exact backend endpoint', async () => {
    const wav = new Blob(['RIFF....WAVE'], { type: 'audio/wav' })
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(wav, {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      }),
    )

    const result = await fetchIdeaAudio(40)

    expect(result.type).toBe('audio/wav')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/ideas/40/audio/')
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      credentials: 'include',
    })
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Accept')).toContain('audio/wav')
  })

  it('preserves bounded backend error codes for the UI', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: 'Text-to-speech engine is not configured on this server.',
          code: 'tts_engine_not_configured',
        }),
        {
          status: 503,
          headers: { 'content-type': 'application/json' },
        },
      ),
    )

    await expect(fetchIdeaAudio(40)).rejects.toMatchObject({
      status: 503,
      body: {
        code: 'tts_engine_not_configured',
      },
    })
  })

  it('forwards AbortSignal without inventing engine or voice parameters', async () => {
    const controller = new AbortController()
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(new Blob(['RIFF....WAVE'], { type: 'audio/wav' }), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      }),
    )

    await fetchIdeaAudio(5, controller.signal)

    const request = fetchMock.mock.calls[0]?.[1]
    expect(request?.signal).toBe(controller.signal)
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('voice=')
    expect(String(fetchMock.mock.calls[0]?.[0])).not.toContain('model=')
  })
})
