// 로그인 전 화면: S01 시작, S02 인증 방식, S02b 메일 인증(가입·로그인), 초대 링크.
import { useState } from 'react'
import { redirect, useLoaderData, useNavigate, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import type { Route } from '../../api/types'
import { recruitLabel } from '../../logic/distance'
import { formatSeoul } from '../../logic/time'
import { MessageScreen } from '../../screens/message'
import { AuthRouteScreen, EmailScreen, StartScreen } from '../../screens/onboarding'
import { api, orNull, unwrap } from '../api'
import { paths } from '../paths'
import { useBack, useRun, useSeason, useSheet } from '../session'
import { recruitOpen, SeasonRulesSheet } from './common'

const ROUTES: readonly Route[] = ['work', 'school', 'invite']
const isRoute = (v: string | null): v is Route => !!v && (ROUTES as readonly string[]).includes(v)

// ─── S01 시작 ───────────────────────────────────────────

export function StartRoute() {
  const season = useSeason()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { open } = useSheet()
  const invite = params.get('invite')
  const note = recruitOpen(season)
    ? `${recruitLabel(season)} · ${formatSeoul(season.schedule.recruit_ends_at, 'date')}까지 모집해요`
    : '이번 시즌 모집은 끝났어요. 다음 시즌에 만나요.'
  return (
    <>
      <StartScreen
        seasonName={season.name}
        recruitArea={season.recruit_area}
        recruitNote={note}
        onJoin={() => navigate(invite ? `${paths.joinEmail}?route=invite&code=${encodeURIComponent(invite)}` : paths.join)}
        onLogin={() => navigate(paths.login)}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
    </>
  )
}

// ─── S02 인증 방식 ───────────────────────────────────────

export function AuthRouteRoute() {
  const { recruit_area } = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  return <AuthRouteScreen recruitArea={recruit_area} onBack={() => back(paths.start)} onSelect={(route) => navigate(`${paths.joinEmail}?route=${route}`)} />
}

// ─── S02b 메일 인증 ──────────────────────────────────────

/** 가입(/join/email?route=&code=)과 로그인(/login)이 같은 화면을 씁니다. */
export function EmailRoute({ mode }: { mode: 'signup' | 'login' }) {
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const [params] = useSearchParams()
  const route = isRoute(params.get('route')) ? (params.get('route') as Route) : 'work'
  const inviteCode = params.get('code')
  const [stage, setStage] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [challenge, setChallenge] = useState<string | null>(null)
  const { busy, error, setError, run } = useRun()

  if (mode === 'signup' && route === 'invite' && !inviteCode) {
    return (
      <MessageScreen
        title={season.invites_open ? '초대 링크로\n들어와 주세요' : '받은 링크로\n들어와 주세요'}
        lead={
          season.invites_open
            ? '친구에게 받은 초대 링크를 누르면 이 단계로 바로 이어져요. 초대장은 한 장에 한 사람만 쓸 수 있어요.'
            : '운영자에게 받은 링크를 누르면 이 단계로 바로 이어져요. 링크는 한 사람만 쓸 수 있어요.'
        }
        onBack={() => back(paths.join)}
        secondary={{ label: '다른 방법 고르기', onClick: () => navigate(paths.join, { replace: true }) }}
      />
    )
  }

  const send = () =>
    run(async () => {
      const body =
        mode === 'login'
          ? { email: email.trim(), intent: 'login' as const }
          : { email: email.trim(), intent: 'signup' as const, route, ...(inviteCode ? { invite_code: inviteCode } : {}) }
      const r = await unwrap(api.POST('/auth/email/start', { body }))
      setChallenge(r.challenge_id)
      setCode('')
      setStage('code')
    })

  const verify = () =>
    run(async () => {
      if (!challenge) return
      const r = await unwrap(api.POST('/auth/email/verify', { body: { challenge_id: challenge, code, client: 'web' } }))
      // 새로 가입했으면 본인 인증(S02c)으로, 이미 있던 계정이면 홈에서 이어서
      navigate(mode === 'signup' && r.created ? paths.verify : paths.home, { replace: true })
    })

  return (
    <EmailScreen
      route={route}
      mode={mode}
      stage={stage}
      email={email}
      code={code}
      error={error}
      busy={busy}
      onEmailChange={(v) => {
        setEmail(v)
        setError(null)
      }}
      onCodeChange={(v) => {
        setCode(v.replace(/\D/g, '').slice(0, 6))
        setError(null)
      }}
      onSend={send}
      onVerify={verify}
      onResend={send}
      onBack={() => {
        if (stage === 'code') {
          setStage('email')
          setError(null)
        } else back(mode === 'login' ? paths.start : paths.join)
      }}
    />
  )
}

// ─── 초대 링크 /i/:code ──────────────────────────────────

/** 초대장이 쓸 수 있으면 시작 화면(S01)으로 보내고, 참가 신청하기를 누르면 초대 경로 메일 인증으로 이어집니다. */
export async function inviteLoader({ params }: LoaderFunctionArgs) {
  const code = params.code ?? ''
  const invite = await orNull(unwrap(api.GET('/invites/{code}', { params: { path: { code } } })), 'not_found', 'invite_invalid')
  if (invite?.valid) throw redirect(`${paths.start}?invite=${encodeURIComponent(code)}`)
  return { found: invite !== null }
}

export function InviteRoute() {
  const { found } = useLoaderData<typeof inviteLoader>()
  const { invites_open } = useSeason()
  const navigate = useNavigate()
  return (
    <MessageScreen
      eyebrow="INVITATION"
      title={invites_open ? '쓸 수 없는\n초대장이에요' : '쓸 수 없는\n링크예요'}
      lead={
        !found
          ? '주소가 잘못됐어요. 받은 링크를 다시 눌러 주세요.'
          : invites_open
            ? '이미 쓴 초대장이거나 초대한 사람이 거둔 초대장이에요. 초대장은 한 장에 한 사람만 쓸 수 있어요.'
            : '이미 쓴 링크이거나 운영자가 거둔 링크예요. 링크는 한 사람만 쓸 수 있어요.'
      }
      primary={{ label: '처음으로', onClick: () => navigate(paths.start, { replace: true }) }}
    />
  )
}
