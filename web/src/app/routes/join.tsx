// 로그인 전 화면: S01 시작, S02 위치 확인, S02b 가입 정보, S02c 휴대폰 인증(가입·로그인), 운영자가 보낸 가입 링크.
import { useEffect, useRef, useState } from 'react'
import { Navigate, redirect, useLoaderData, useNavigate, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import type { ConsentKind } from '../../api/types'
import { checkArea } from '../../logic/area'
import { resumePath } from '../../logic/flow'
import { AGE_OUT_OF_RANGE, canRecruit, parseBirthDigits } from '../../logic/signup'
import { formatSeoul } from '../../logic/time'
import { tipFor } from '../../logic/tips'
import { normalizePhone } from '../../logic/validate'
import { MessageScreen } from '../../screens/message'
import { AreaScreen, PhoneScreen, SignUpInfoScreen, StartScreen, type AreaState } from '../../screens/onboarding'
import { api, orNull, sid, unwrap } from '../api'
import { DEMO } from '../demo'
import { currentPosition } from '../location'
import { paths } from '../paths'
import { sendCode, type SentCode } from '../phoneAuth'
import { useBack, useRun, useSeason, useSheet } from '../session'
import { clearSignUp, signUpDraft, startSignUp, updateSignUp, type SignUpDraft } from '../signupDraft'
import { openDoc, recruitOpen, SeasonRulesSheet } from './common'

// ─── S01 시작 ───────────────────────────────────────────

export function StartRoute() {
  const season = useSeason()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { open } = useSheet()
  const inviteCode = params.get('invite')
  const note = recruitOpen(season)
    ? `${season.recruit_area.name} · ${formatSeoul(season.schedule.recruit_ends_at, 'date')}까지 모집해요`
    : '이번 시즌 모집은 끝났어요. 다음 시즌에 만나요.'
  const join = () => {
    if (!inviteCode) return navigate(paths.join)
    startSignUp({ route: 'invite', inviteCode })
    navigate(paths.joinInfo)
  }
  return (
    <>
      <StartScreen
        seasonName={season.name}
        recruitArea={season.recruit_area.name}
        recruitNote={note}
        women={season.stats.women}
        men={season.stats.men}
        onJoin={join}
        onLogin={() => navigate(paths.login)}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
    </>
  )
}

// ─── S02 위치 확인 ───────────────────────────────────────

export function AreaRoute() {
  const { recruit_area: area } = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const [state, setState] = useState<AreaState>('ask')
  const pass = () => {
    startSignUp({ route: 'area' }) // 통과했다는 것만 남기고 좌표는 버립니다
    navigate(paths.joinInfo)
  }
  const check = async () => {
    setState('checking')
    const r = await currentPosition()
    if (!r.ok) return setState(r.reason)
    const result = checkArea(area, r.position)
    if (result !== 'inside') return setState(result)
    pass()
  }
  return (
    <AreaScreen
      area={area.name}
      state={state}
      onCheck={() => void check()}
      // 데모에서는 어디서나 가입 화면을 볼 수 있게 위치 확인을 건너뛸 수 있습니다.
      secondary={DEMO ? { label: '데모: 위치 확인 건너뛰기', onClick: pass } : undefined}
      tip={tipFor('area', new Date())}
      onBack={() => back(paths.start)}
    />
  )
}

// ─── S02b 가입 정보 ──────────────────────────────────────

export async function signUpInfoLoader() {
  // 위치 확인이나 가입 링크를 거치지 않았으면(새로고침 포함) 처음부터
  if (!signUpDraft()) throw redirect(paths.join)
  return unwrap(api.GET('/consents/current'))
}

export function SignUpInfoRoute() {
  const { documents } = useLoaderData<typeof signUpInfoLoader>()
  const navigate = useNavigate()
  const back = useBack()
  const [draft, setDraft] = useState(signUpDraft)
  const [birthError, setBirthError] = useState<string | null>(null)
  if (!draft) return <Navigate to={paths.join} replace />

  // 민감정보(종교) 동의는 그 문항에서 따로 받습니다.
  const asked = documents.filter((d) => d.kind !== 'sensitive')
  const agreed = (d: (typeof documents)[number]) => draft.consents.some((c) => c.kind === d.kind && c.version === d.version)
  const change = (next: Partial<SignUpDraft>) => {
    updateSignUp(next)
    setDraft(signUpDraft())
  }
  const toggle = (kind: ConsentKind) =>
    change({ consents: asked.filter((d) => (d.kind === kind ? !agreed(d) : agreed(d))).map((d) => ({ kind: d.kind, version: d.version })) })

  const next = () => {
    const birthDate = parseBirthDigits(draft.birthDigits)
    if (!birthDate) return setBirthError('생년월일을 다시 확인해 주세요.')
    if (!canRecruit(birthDate, new Date())) return setBirthError(AGE_OUT_OF_RANGE)
    navigate(paths.joinPhone)
  }

  return (
    <SignUpInfoScreen
      birthDigits={draft.birthDigits}
      birthError={birthError}
      gender={draft.gender}
      consents={asked.map((d) => ({ kind: d.kind, title: d.title, required: d.required, checked: agreed(d) }))}
      onBirth={(birthDigits) => {
        change({ birthDigits })
        setBirthError(null)
      }}
      onGender={(gender) => change({ gender })}
      onToggle={toggle}
      onView={(kind) => openDoc(asked.find((d) => d.kind === kind)!.url)}
      onNext={next}
      onBack={() => back(paths.join)}
    />
  )
}

// ─── S02c 휴대폰 인증 ────────────────────────────────────

/** 문자를 다시 받을 수 있을 때까지. 한 번 보낼 때마다 요금이 들어서 연달아 누르지 못하게 합니다. */
const RESEND_SECONDS = 30

/** 가입(/join/phone)과 로그인(/login)이 같은 화면을 씁니다. */
export function PhoneRoute({ mode }: { mode: 'signup' | 'login' }) {
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const [draft] = useState(signUpDraft)
  const [sent, setSent] = useState<SentCode | null>(null)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [noAccount, setNoAccount] = useState(false)
  const [wait, setWait] = useState(0)
  /** 확인을 마친 토큰. 코드는 한 번만 쓸 수 있어서, 서버 요청만 실패했을 때 다시 씁니다. */
  const token = useRef<string | null>(null)
  const { busy, error, setError, run } = useRun()

  useEffect(() => {
    if (wait === 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const birthDate = draft && parseBirthDigits(draft.birthDigits)
  const gender = draft?.gender
  if (mode === 'signup' && !(draft && birthDate && gender)) return <Navigate to={draft ? paths.joinInfo : paths.join} replace />

  const toPhone = () => {
    setSent(null)
    setCode('')
    token.current = null
  }

  const send = () => {
    const number = normalizePhone(phone)
    if (!number) return setError('휴대폰 번호를 다시 확인해 주세요.')
    setNoAccount(false)
    void run(async () => {
      const next = await sendCode(number)
      setCode('')
      token.current = null
      setSent(next)
      setWait(RESEND_SECONDS)
    })
  }

  const signUp = async (id_token: string) => {
    if (!(draft && birthDate && gender)) return
    const r = await unwrap(
      api.POST('/auth/signup', {
        body: {
          id_token,
          client: 'web',
          route: draft.route,
          ...(draft.inviteCode ? { invite_code: draft.inviteCode } : {}),
          birth_date: birthDate,
          gender,
          consents: draft.consents,
        },
      }),
    )
    clearSignUp()
    // 이미 있던 계정이면 홈에서 이어서. 참가 신청 시작이 실패해도 가입은 끝났으니 홈에서 다시 누르면 됩니다.
    const entry = r.created ? await unwrap(api.POST('/seasons/{season_id}/entry', { params: { path: sid(season) } })).catch(() => null) : null
    navigate(entry?.status === 'onboarding' ? resumePath(entry.onboarding.missing) : paths.home, { replace: true })
  }

  const logIn = async (id_token: string) => {
    await unwrap(api.POST('/auth/login', { body: { id_token, client: 'web' } }))
    navigate(paths.home, { replace: true })
  }

  const verify = () =>
    run(
      async () => {
        if (!sent) return
        token.current ??= await sent.confirm(code)
        await (mode === 'signup' ? signUp : logIn)(token.current)
      },
      (e) => {
        if (e.code !== 'phone_unverified' && e.code !== 'no_account') return false
        toPhone()
        setNoAccount(e.code === 'no_account')
        setError(e.message)
        return true
      },
    )

  return (
    <PhoneScreen
      mode={mode}
      stage={sent ? 'code' : 'phone'}
      phone={phone}
      code={code}
      error={error}
      busy={busy}
      wait={wait}
      tip={tipFor('phone', new Date())}
      onPhone={(v) => {
        setPhone(v)
        setError(null)
      }}
      onCode={(v) => {
        setCode(v.replace(/\D/g, '').slice(0, 6))
        setError(null)
      }}
      onSend={send}
      onVerify={() => void verify()}
      onJoin={noAccount ? () => navigate(paths.join) : undefined}
      onBack={() => {
        if (!sent) return back(mode === 'login' ? paths.start : paths.joinInfo)
        toPhone()
        setError(null)
      }}
    />
  )
}

// ─── 가입 링크 /i/:code ──────────────────────────────────

/** 쓸 수 있는 링크면 시작 화면(S01)으로 보내고, 참가 신청하기를 누르면 위치 확인 없이 가입 정보로 이어집니다. */
export async function inviteLoader({ params }: LoaderFunctionArgs) {
  const code = params.code ?? ''
  const invite = await orNull(unwrap(api.GET('/invites/{code}', { params: { path: { code } } })), 'not_found')
  if (invite?.valid) throw redirect(`${paths.start}?invite=${encodeURIComponent(code)}`)
  return { found: invite !== null }
}

export function InviteRoute() {
  const { found } = useLoaderData<typeof inviteLoader>()
  const navigate = useNavigate()
  return (
    <MessageScreen
      eyebrow="INVITATION"
      title={'쓸 수 없는\n링크예요'}
      lead={found ? '모집이 끝났거나 새 링크로 바뀌었어요. 보내 준 사람에게 다시 물어봐 주세요.' : '주소가 잘못됐어요. 받은 링크를 다시 눌러 주세요.'}
      primary={{ label: '처음으로', onClick: () => navigate(paths.start, { replace: true }) }}
    />
  )
}
