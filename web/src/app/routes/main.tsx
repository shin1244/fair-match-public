// 하단 탭 화면 연결: S06 홈(+S06b 일정), S07 초대, S15 내 정보.
import { useCallback, useState } from 'react'
import { redirect, useLoaderData, useNavigate, useRevalidator } from 'react-router'
import type { Invite } from '../../api/types'
import { homeActionPath } from '../../logic/flow'
import { genderLabel, homeDates, scheduleItems, statsNote, verifiedNote } from '../../logic/format'
import { homeState, nextOnboardingStep } from '../../logic/home'
import { firstUnanswered } from '../../logic/survey'
import { formatSeoul } from '../../logic/time'
import { HomeScreen, InviteScreen, ListSheet, MeScreen, ScheduleSheet, type InviteTicket, type MeItem } from '../../screens/home'
import { MessageScreen } from '../../screens/message'
import { ConfirmSheet, Toast } from '../../ui'
import { api, orNull, requireSeason, sid, unwrap } from '../api'
import { paths } from '../paths'
import { loadEntry, useMe, useRun, useSeason, useSheet } from '../session'
import { copyText, downloadJson, SeasonRulesSheet, useTabs } from './common'

// ─── S06 홈 ─────────────────────────────────────────────

export async function homeLoader() {
  const season = await requireSeason()
  const [entry, profile] = await Promise.all([loadEntry(season), unwrap(api.GET('/me/profile'))])
  // 설문을 이어서 할 차례면 몇 번째 문항부터인지
  let surveyNumber = 1
  if (entry?.status === 'onboarding' && nextOnboardingStep(entry.onboarding.missing) === 'survey') {
    const [survey, answers] = await Promise.all([
      unwrap(api.GET('/seasons/{season_id}/survey', { params: { path: sid(season) } })),
      unwrap(api.GET('/seasons/{season_id}/entry/survey', { params: { path: sid(season) } })),
    ])
    const i = firstUnanswered(survey.questions, answers.answers.map((a) => a.question_key))
    surveyNumber = i >= 0 ? i + 1 : 1
  }
  return { entry, name: profile.display_name, surveyNumber }
}

export function HomeRoute() {
  const { entry, name, surveyNumber } = useLoaderData<typeof homeLoader>()
  const season = useSeason()
  const me = useMe()
  const navigate = useNavigate()
  const tabs = useTabs()
  const { sheet, open, close } = useSheet()
  const now = new Date()
  const state = homeState(season, entry, now)
  const action = state.kind === 'join' ? paths.verify : homeActionPath(state, surveyNumber) // 로그인한 사람의 참가 신청은 S02c 부터
  return (
    <>
      <HomeScreen
        seasonName={season.name}
        userName={name ?? me.email.split('@')[0]!}
        state={state}
        dates={homeDates(season, state, now)}
        scheduleNote={`발표 ${formatSeoul(season.schedule.announce_at, 'date')}`}
        invitesOpen={season.invites_open}
        onAction={() => action && navigate(action)}
        onSchedule={() => open('schedule')}
        onTab={tabs}
      />
      <ScheduleSheet open={sheet === 'schedule'} title={`${season.name} 일정`} items={scheduleItems(season, now)} statsNote={statsNote(season)} onClose={close} />
    </>
  )
}

// ─── S07 초대 ───────────────────────────────────────────

export async function invitesLoader() {
  const season = await requireSeason()
  if (!season.invites_open) throw redirect(paths.home)
  const overview = await orNull(unwrap(api.GET('/seasons/{season_id}/invites', { params: { path: sid(season) } })), 'not_participant')
  return { overview }
}

const INVITE_STATUS: Record<Invite['status'], string> = { open: '아직 안 씀', claimed: '가입하는 중', redeemed: '참가했어요', revoked: '거뒀어요' }

export function InvitesRoute() {
  const { overview } = useLoaderData<typeof invitesLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const tabs = useTabs()
  const revalidator = useRevalidator()
  const { sheet, open, close } = useSheet()
  const [note, setNote] = useState<string | null>(null)
  const clearNote = useCallback(() => setNote(null), [])
  const { busy, error, clear, run } = useRun()

  if (!overview) {
    return (
      <MessageScreen
        eyebrow="INVITATION"
        title={'참가 신청을 마치면\n초대장을 보낼 수 있어요'}
        lead="초대받은 친구는 IT 업계나 이공계가 아니어도 참가할 수 있어요."
        primary={{ label: '홈으로', onClick: () => navigate(paths.home) }}
      />
    )
  }

  const shortage = overview.shortage_gender
  const quotas = [...overview.quotas].sort((a, b) => Number(b.gender === shortage) - Number(a.gender === shortage))
  const ticket = (q: (typeof quotas)[number] | undefined): InviteTicket =>
    q ? { genderLabel: genderLabel(q.gender), remaining: q.remaining } : { genderLabel: '', remaining: 0 }
  const path = { params: { path: sid(season) } }

  // 링크 복사 = 초대장 한 장 만들기(한 장에 한 사람). 쓰지 않은 초대장은 '내가 초대한 사람'에서 거둘 수 있습니다.
  const copy = (which: 'main' | 'other') => {
    const q = quotas[which === 'main' ? 0 : 1]
    if (!q || busy) return
    void run(async () => {
      const invite = await unwrap(api.POST('/seasons/{season_id}/invites', { ...path, body: { gender: q.gender } }))
      const copied = await copyText(invite.url)
      setNote(copied ? `${genderLabel(q.gender)} 친구 초대 링크를 복사했어요. 한 사람만 쓸 수 있어요.` : `이 주소를 친구에게 보내 주세요: ${invite.url}`)
      await revalidator.revalidate()
    })
  }

  const revoke = (code: string) =>
    run(async () => {
      await unwrap(api.DELETE('/seasons/{season_id}/invites/{code}', { params: { path: { ...sid(season), code } } }))
      await revalidator.revalidate()
    })

  return (
    <>
      <InviteScreen
        seasonName={season.name}
        shortageNote={shortage ? `지금은 ${genderLabel(shortage)} 참가자가 부족해요.` : null}
        main={ticket(quotas[0])}
        other={ticket(quotas[1])}
        invitedCount={overview.invited_count}
        onCopy={copy}
        onOther={() => copy('other')}
        onInvited={() => open('invited')}
        onRules={() => open('rules')}
        onTab={tabs}
      />
      <ListSheet
        open={sheet === 'invited'}
        title="내가 보낸 초대장"
        empty="아직 보낸 초대장이 없어요."
        busy={busy}
        error={sheet === 'invited' ? error : null}
        items={[...overview.invites].reverse().map((i) => ({
          id: i.code,
          title: `${genderLabel(i.gender)} 친구 초대장`,
          sub: `${INVITE_STATUS[i.status]} · ${formatSeoul(i.created_at, 'date')}`,
          action: i.status === 'open' ? { label: '거두기', onClick: () => void revoke(i.code) } : undefined,
        }))}
        onClose={close}
      />
      <SeasonRulesSheet />
      <Toast message={sheet === 'invited' ? null : (error ?? note)} onClose={error ? clear : clearNote} />
    </>
  )
}

// ─── S15 내 정보와 데이터 ────────────────────────────────

export async function meLoader() {
  const season = await requireSeason()
  const [entry, profile, photos, reports] = await Promise.all([
    loadEntry(season),
    unwrap(api.GET('/me/profile')),
    unwrap(api.GET('/me/photos')),
    unwrap(api.GET('/me/reports')),
  ])
  return { entry, profile, cover: photos.photos[0] ?? null, reports: reports.reports }
}

const REPORT_STATUS = { open: '접수됨', reviewing: '살펴보는 중', actioned: '조치했어요', dismissed: '조치하지 않았어요' } as const
const REPORT_REASON = { photo: '사진', fake_profile: '사실과 다른 프로필', abusive: '불쾌한 언행', no_show: '약속 불참', other: '그 밖의 문제' } as const

export function MeRoute() {
  const { entry, profile, cover, reports } = useLoaderData<typeof meLoader>()
  const me = useMe()
  const season = useSeason()
  const navigate = useNavigate()
  const tabs = useTabs()
  const revalidator = useRevalidator()
  const { sheet, open, close } = useSheet()
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null)
  const { busy, error, clear, run } = useRun()
  const participating = entry !== null && (entry.status === 'onboarding' || entry.status === 'ready')

  const item = (id: MeItem) => {
    switch (id) {
      case 'profile':
        return navigate(`${paths.photos}?from=me`)
      case 'survey':
        return navigate(`${paths.survey(1)}?from=me`)
      case 'exclusions':
        return navigate(`${paths.exclude}?from=me`)
      case 'notify':
        return void run(async () => {
          await unwrap(api.PATCH('/me', { body: { notify_email: !me.notify_email } }))
          await revalidator.revalidate()
        })
      case 'rules':
        return open('rules')
      case 'reports':
        return open('reports')
      case 'data':
        return void run(async () => {
          const data = await unwrap(api.GET('/me/export'))
          downloadJson('fair-match-my-data.json', data)
        })
    }
  }

  const doConfirm = () =>
    run(async () => {
      if (confirm === 'cancel') {
        await unwrap(api.DELETE('/seasons/{season_id}/entry', { params: { path: sid(season) } }))
        setConfirm(null)
        navigate(paths.home, { replace: true })
      } else if (confirm === 'delete') {
        await unwrap(api.DELETE('/me'))
        navigate(paths.start, { replace: true })
      }
    })

  return (
    <>
      <MeScreen
        name={profile.display_name ?? me.email}
        verifiedNote={verifiedNote(me)}
        photo={cover}
        notifyLabel={me.notify_email ? '메일로 받기' : '받지 않기'}
        dataNote="내려받기"
        invitesOpen={season.invites_open}
        onItem={item}
        onCancelEntry={participating ? () => setConfirm('cancel') : undefined}
        onDeleteAccount={() => setConfirm('delete')}
        onLogout={() =>
          void run(async () => {
            await unwrap(api.POST('/auth/logout'))
            navigate(paths.start, { replace: true })
          })
        }
        onTab={tabs}
      />
      <ListSheet
        open={sheet === 'reports'}
        title="신고 내역"
        empty="신고한 적이 없어요."
        items={reports.map((r) => ({
          id: String(r.id),
          title: `${r.target_display_name ?? '알 수 없음'} · ${REPORT_REASON[r.reason]}`,
          sub: `${REPORT_STATUS[r.status]} · ${formatSeoul(r.created_at, 'date')}${r.block ? ' · 다시 만나지 않기' : ''}`,
        }))}
        onClose={close}
      />
      <ConfirmSheet
        open={confirm !== null}
        title={confirm === 'delete' ? '탈퇴하고 데이터를 지울까요?' : '이번 시즌 참가를 취소할까요?'}
        body={
          confirm === 'delete'
            ? '프로필, 사진, 설문 답, 이번 시즌 기록을 지우고 되돌릴 수 없어요.\n신고와 차단 기록은 다시 가입해도 남아요.'
            : '이번 시즌 매칭에서 빠져요. 이미 받은 후보와 낸 순위는 쓰이지 않아요.'
        }
        confirmLabel={confirm === 'delete' ? '탈퇴하기' : '참가 취소'}
        danger
        busy={busy}
        error={confirm ? error : null}
        onConfirm={() => void doConfirm()}
        onClose={() => setConfirm(null)}
      />
      <SeasonRulesSheet />
      <Toast message={confirm ? null : error} onClose={clear} />
    </>
  )
}
