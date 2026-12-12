import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, Coffee, Play, Wallet, BookOpen } from 'lucide-react'
import { api, errText, session } from './api'
import { createDemo, seedDemo } from './demo'
import { LedgerApp } from './LedgerApp'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './styles.css'

export function Brand() {
  return (
    <span className="brand">
      <img src="./mark.svg" alt="" width="36" height="36" />
      Hoo Ledger
    </span>
  )
}

function Login({ onLogin }: { onLogin: (email: string | null) => void }) {
  const [signup, setSignup] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function enter(form?: FormData) {
    setBusy(true)
    setError('')
    try {
      if (form) {
        await api(signup ? 'register' : 'login', 'POST', Object.fromEntries(form))
        onLogin(await session())
      } else {
        onLogin(await createDemo())
      }
    } catch (e) {
      setError(errText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="sign">
      <section className="intro">
        <Brand />
        <div className="intro-content">
          <h1>
            오늘의 기록으로
            <br />
            내일의 잔액까지.
          </h1>
          <p>
            여러 태그로 지출을 분류하고, 정기결제를 반영한
            <br />
            예상 잔액을 한눈에 확인하세요.
          </p>
          <div className="illustration" aria-hidden="true">
            <div className="paper">
              <div>
                <Wallet size={18} />
                이번 달 지출 <small>예시</small>
              </div>
              <strong>324,500원</strong>
              <div className="bars">
                {[30, 48, 42, 55, 32, 61, 75, 42, 51, 72, 55, 89, 58, 74, 100, 80].map((v, i) => (
                  <i key={i} style={{ height: v + '%' }} />
                ))}
              </div>
            </div>
            <div className="receipt">
              <div className="stamp">
                <Coffee size={23} />
              </div>
              <div>
                <b>스타벅스</b>
                <div>
                  <span className="chip">카페</span>
                  <span className="chip">공부</span>
                </div>
              </div>
              <strong>−4,800원</strong>
            </div>
          </div>
        </div>
        <span className="intro-caption">
          <BookOpen size={15} /> 개인 가계부
        </span>
      </section>
      <section className="auth">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void enter(new FormData(e.currentTarget))
          }}
        >
          <h2>{signup ? '회원가입' : '로그인'}</h2>
          <p>{signup ? '이메일로 나만의 가계부를 만들어 보세요.' : '이메일과 비밀번호를 입력해 주세요.'}</p>
          <label>
            이메일
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="name@example.com"
              maxLength={254}
            />
          </label>
          <label>
            비밀번호
            <input
              name="password"
              type="password"
              autoComplete={signup ? 'new-password' : 'current-password'}
              required
              minLength={8}
              placeholder="8자 이상 입력"
            />
          </label>
          {error && <div role="alert">{error}</div>}
          <button className="primary" disabled={busy}>
            {busy ? '준비 중…' : signup ? '가입하고 시작하기' : '로그인'} <ArrowRight size={18} />
          </button>
          <p className="center">
            {signup ? '이미 계정이 있나요?' : '처음 사용하시나요?'}{' '}
            <button
              disabled={busy}
              className="link"
              type="button"
              onClick={() => {
                setSignup(!signup)
                setError('')
              }}
            >
              {signup ? '로그인' : '회원가입'}
              <ArrowUpRight size={14} />
            </button>
          </p>
          {!signup && (
            <div className="try">
              <button className="outline" type="button" onClick={() => void enter()} disabled={busy}>
                <Play size={16} />
                샘플 가계부 열기
              </button>
              <small>매번 새 체험 계정을 만듭니다. 로그아웃 후에는 다시 열 수 없어요.</small>
            </div>
          )}
        </form>
      </section>
    </main>
  )
}

function App() {
  const [email, setEmail] = useState<string | null>()
  const [error, setError] = useState('')
  useEffect(() => {
    const sync = () =>
      void session()
        .then(setEmail)
        .catch((e) => setError(errText(e)))
    sync()
    window.addEventListener('session-ended', sync)
    return () => window.removeEventListener('session-ended', sync)
  }, [])
  if (error)
    return (
      <main className="wait">
        {error}
        <button className="outline" onClick={() => location.reload()}>
          다시 연결
        </button>
      </main>
    )
  if (email === undefined) return <main className="wait">가계부를 여는 중…</main>
  if (!email) return <Login onLogin={setEmail} />
  return (
    <LedgerApp
      email={email}
      brand={<Brand />}
      logout={async () => {
        await api('logout', 'POST')
        setEmail(await session())
      }}
    />
  )
}

const root = createRoot(document.getElementById('root')!)
if (import.meta.env.MODE === 'pages') {
  document.title = 'Hoo Ledger · 체험용 가계부'
  root.render(<main className="wait">샘플 가계부를 여는 중…</main>)
  seedDemo()
    .then(() =>
      root.render(
        <>
          <aside className="preview-bar">
            <span>
              <b>GitHub Pages 데모</b>　예시 데이터로 체험하세요. 새로고침하면 변경 사항이 사라집니다.
            </span>
            <a href="https://github.com/bosskun1201/hoo-ledger" target="_blank" rel="noopener noreferrer">
              소스 코드 <ArrowUpRight size={14} />
            </a>
          </aside>
          <LedgerApp
            email="sample-pages@example.test"
            brand={<Brand />}
            logout={async () => location.reload()}
          />
        </>,
      ),
    )
    .catch(() =>
      root.render(
        <main className="wait">
          샘플을 열지 못했습니다.
          <button className="outline" onClick={() => location.reload()}>
            다시 시도
          </button>
        </main>,
      ),
    )
} else {
  root.render(<App />)
}
