import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ApiError } from '../../../api/client'
import { fetchIdeaAudio } from '../../../api/tts'
import { Button } from '../../../components/ui/Button'

type IdeaAudioPlayerProps = {
  ideaId: number
  language: string
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const

function errorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  const code = error.body?.code
  return typeof code === 'string' ? code : null
}

export function IdeaAudioPlayer({ ideaId, language }: IdeaAudioPlayerProps) {
  const { t } = useTranslation()
  const supportedLanguage = language === 'en' || language === 'fa'
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [playbackRate, setPlaybackRate] = useState(1)
  const audioRef = useRef<HTMLAudioElement>(null)
  const objectUrlRef = useRef<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    }
  }, [])

  const loadAudio = async () => {
    if (!supportedLanguage || loading) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setLoading(true)
    setError(null)

    try {
      const blob = await fetchIdeaAudio(ideaId, controller.signal)
      const nextUrl = URL.createObjectURL(blob)

      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = nextUrl
      setAudioUrl(nextUrl)
    } catch (requestError) {
      if (requestError instanceof DOMException && requestError.name === 'AbortError') return
      setError(requestError)
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setLoading(false)
    }
  }

  const updatePlaybackRate = (nextRate: number) => {
    setPlaybackRate(nextRate)
    if (audioRef.current) audioRef.current.playbackRate = nextRate
  }

  const code = errorCode(error)
  const errorMessage =
    code === 'tts_engine_not_configured'
      ? t('tts.engineUnavailable')
      : code === 'tts_language_unsupported'
        ? t('tts.unsupportedLanguage')
        : code === 'tts_generation_failed'
          ? t('tts.generationFailed')
          : error instanceof ApiError && error.status === 404
            ? t('tts.ideaUnavailable')
            : t('tts.loadError')

  return (
    <section className="idea-audio-player" aria-labelledby={`idea-audio-title-${ideaId}`}>
      <div className="idea-audio-player__copy">
        <span className="idea-audio-player__icon" aria-hidden="true">
          ◖
        </span>
        <div>
          <strong id={`idea-audio-title-${ideaId}`}>{t('tts.title')}</strong>
          <p>{t('tts.body')}</p>
        </div>
      </div>

      {!supportedLanguage ? (
        <p className="idea-audio-player__notice" role="status">
          {t('tts.unsupportedLanguage')}
        </p>
      ) : audioUrl ? (
        <div className="idea-audio-player__controls">
          <audio
            ref={audioRef}
            controls
            preload="metadata"
            src={audioUrl}
            aria-label={t('tts.audioLabel')}
          >
            {t('tts.audioUnsupported')}
          </audio>
          <label className="idea-audio-player__speed">
            <span>{t('tts.speed')}</span>
            <select
              value={playbackRate}
              onChange={(event) => updatePlaybackRate(Number(event.target.value))}
            >
              {PLAYBACK_RATES.map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <Button
          className="idea-audio-player__load"
          variant="secondary"
          disabled={loading}
          onClick={() => void loadAudio()}
        >
          {loading ? t('tts.loading') : t('tts.listen')}
        </Button>
      )}

      {Boolean(error) && !audioUrl && (
        <div className="idea-audio-player__error" role="alert">
          <span>{errorMessage}</span>
          {code !== 'tts_language_unsupported' && (
            <button type="button" disabled={loading} onClick={() => void loadAudio()}>
              {t('common.retry')}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
