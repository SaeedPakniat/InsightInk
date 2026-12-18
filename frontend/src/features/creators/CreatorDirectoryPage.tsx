import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

import { Button } from '../../components/ui/Button'
import { getInitials, formatUiNumber } from '../ideas/presentation'
import { useCreators } from './creatorQueries'

export function CreatorDirectoryPage() {
  const { i18n, t } = useTranslation()
  const isEnglishUi = i18n.language.startsWith('en')
  const creatorsQuery = useCreators()

  return (
    <section className="creator-directory-page" aria-labelledby="creator-directory-title">
      <div className="creator-directory-page__rail">
        <header className="creator-directory-page__header">
          <p className="eyebrow">{t('creator.directoryEyebrow')}</p>
          <h1 id="creator-directory-title">{t('creator.directoryTitle')}</h1>
          <p>{t('creator.directoryBody')}</p>
        </header>

        {creatorsQuery.isPending ? (
          <div className="creator-directory-page__grid" role="status" aria-live="polite">
            <span className="sr-only">{t('creator.directoryLoading')}</span>
            <CreatorDirectorySkeleton />
            <CreatorDirectorySkeleton />
            <CreatorDirectorySkeleton />
          </div>
        ) : creatorsQuery.isError ? (
          <div className="personalized-feed__state" role="alert">
            <strong>{t('creator.directoryErrorTitle')}</strong>
            <p>{t('creator.directoryErrorBody')}</p>
            <Button variant="secondary" onClick={() => void creatorsQuery.refetch()}>
              {t('common.retry')}
            </Button>
          </div>
        ) : creatorsQuery.data.length === 0 ? (
          <div className="personalized-feed__state creator-directory-page__empty">
            <span aria-hidden="true">◇</span>
            <strong>{t('creator.directoryEmptyTitle')}</strong>
            <p>{t('creator.directoryEmptyBody')}</p>
          </div>
        ) : (
          <div className="creator-directory-page__grid">
            {creatorsQuery.data.map((creator) => {
              const preferredBio = isEnglishUi ? creator.bio_en.trim() : creator.bio_fa.trim()
              const fallbackBio = isEnglishUi ? creator.bio_fa.trim() : creator.bio_en.trim()
              const bio = preferredBio || fallbackBio
              const bioLanguage = preferredBio
                ? isEnglishUi
                  ? 'en'
                  : 'fa'
                : fallbackBio
                  ? isEnglishUi
                    ? 'fa'
                    : 'en'
                  : undefined

              return (
                <article className="creator-directory-card" key={creator.id}>
                  <div className="creator-directory-card__identity">
                    {creator.avatar ? (
                      <img
                        className="creator-directory-card__avatar"
                        src={creator.avatar}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span
                        className="creator-directory-card__avatar creator-directory-card__avatar--fallback"
                        aria-hidden="true"
                      >
                        {getInitials(creator.display_name)}
                      </span>
                    )}

                    <div className="creator-directory-card__name">
                      <h2 dir="auto">{creator.display_name}</h2>
                      {creator.is_verified && (
                        <span className="creator-directory-card__verified">
                          <span aria-hidden="true">✓</span>
                          {t('creator.verified')}
                        </span>
                      )}
                    </div>
                  </div>

                  <p
                    className={`creator-directory-card__bio${bio ? '' : ' creator-directory-card__bio--empty'}`}
                    lang={bioLanguage}
                    dir={bioLanguage === 'fa' ? 'rtl' : bioLanguage === 'en' ? 'ltr' : undefined}
                  >
                    {bio || t('creator.noBio')}
                  </p>

                  <dl className="creator-directory-card__stats">
                    <div>
                      <dt>{t('creator.ideas')}</dt>
                      <dd>{formatUiNumber(creator.idea_count, isEnglishUi)}</dd>
                    </div>
                    <div>
                      <dt>{t('creator.followers')}</dt>
                      <dd>{formatUiNumber(creator.follower_count, isEnglishUi)}</dd>
                    </div>
                    <div>
                      <dt>{t('creator.sparks')}</dt>
                      <dd>{formatUiNumber(creator.spark_count, isEnglishUi)}</dd>
                    </div>
                  </dl>

                  <Link
                    className="button button--secondary creator-directory-card__link"
                    to={`/creators/${creator.id}`}
                  >
                    {t('creator.viewProfile', { name: creator.display_name })}
                  </Link>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

function CreatorDirectorySkeleton() {
  return (
    <div className="creator-directory-card creator-directory-card--skeleton" aria-hidden="true">
      <span className="idea-skeleton creator-directory-skeleton__avatar" />
      <span className="idea-skeleton creator-directory-skeleton__title" />
      <span className="idea-skeleton creator-directory-skeleton__line" />
      <span className="idea-skeleton creator-directory-skeleton__line" />
    </div>
  )
}
