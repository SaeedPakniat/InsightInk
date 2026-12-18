import { API_BASE_URL, ApiError } from './client'
import type { ApiErrorBody } from './types'

async function parseErrorBody(response: Response): Promise<ApiErrorBody | null> {
  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) return null

  try {
    return (await response.json()) as ApiErrorBody
  } catch {
    return null
  }
}

export async function fetchIdeaAudio(ideaId: number, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}/ideas/${ideaId}/audio/`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'audio/wav, application/json',
    },
    signal,
  })

  if (!response.ok) {
    throw new ApiError(response.status, await parseErrorBody(response))
  }

  return response.blob()
}
