import { language, setLanguage, t } from './language'

export function LanguageSwitch({ refresh }: { refresh: () => void }) {
  return (
    <div className="languages" role="group" aria-label={t('Language', '언어')}>
      {(['en', 'ko'] as const).map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={language === code}
          aria-label={code === 'en' ? 'English' : '한국어'}
          onClick={() => {
            setLanguage(code)
            refresh()
          }}
        >
          {code === 'en' ? 'EN' : '한국어'}
        </button>
      ))}
    </div>
  )
}
