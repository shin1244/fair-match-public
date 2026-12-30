// 하단 탭 화면 연결: S06 홈(+S06b 일정), S15 내 정보.
import { useState } from 'react'
import { useLoaderData, useNavigate, useRevalidator } from 'react-router'
import { homeActionPath } from '../../logic/flow'
import { homeDates, scheduleItems, statsNote } from '../../logic/format'
import { homeState, nextOnboardingStep } from '../../logic/home'
import { firstUnanswered } from '../../logic/survey'
import { formatSeoul } from '../../logic/time'
import { homeTipPlace, tipFor } from '../../logic/tips'
import { HomeScreen, ListSheet, MeScreen, ScheduleSheet, type MeItem } from '../../screens/home'
import { ConfirmSheet, Toast } from '../../ui'
import { api, requireSeason, sid, unwrap } from '../api'
import { paths } from '../paths'
import { loadEntry, useMe, useRun, useSeason, useSheet } from '../session'
import { downloadJson, SeasonRulesSheet, useTabs } from './common'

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
  const [photoResult, feedback] =
    season.phase === 'announced' && entry?.status === 'ready'
      ? await Promise.all([
          unwrap(api.GET('/seasons/{season_id}/photo-result', { params: { path: sid(season) } })),
          unwrap(api.GET('/seasons/{season_id}/feedback', { params: { path: sid(season) } })),
        ])
      : [null, null]
  return { entry, name: profile.display_name, surveyNumber, photoResultAt: photoResult?.available_at ?? null, feedbackAt: feedback?.available_at ?? null }
}

export function HomeRoute() {
  const { entry, name, surveyNumber, photoResultAt, feedbackAt } = useLoaderData<typeof homeLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const tabs = useTabs()
  const { sheet, open, close } = useSheet()
  const now = new Date()
  const state = homeState(season, entry, now)
  const action = homeActionPath(state, surveyNumber)
  const tipPlace = homeTipPlace(state)
  const opened = (at: string | null) => at !== null && now.getTime() >= Date.parse(at)
  return (
    <>
      <HomeScreen
        seasonName={season.name}
        userName={name}
        state={state}
        dates={homeDates(season, state, now)}
        scheduleNote={`발표 ${formatSeoul(season.schedule.announce_at, 'date')}`}
        onAction={() => action && navigate(action)}
        onSchedule={() => open('schedule')}
        onPhotoResult={opened(photoResultAt) ? () => navigate(paths.photoResult) : undefined}
        onFeedback={opened(feedbackAt) ? () => navigate(paths.feedback) : undefined}
        tip={tipPlace && tipFor(tipPlace, now)}
        onTab={tabs}
      />
      <ScheduleSheet open={sheet === 'schedule'} title={`${season.name} 일정`} items={scheduleItems(season, now)} statsNote={statsNote(season)} onClose={close} />
    </>
  )
}

// ─── S15 내 정보와 데이터 ────────────────────────────────

export async function meLoader() {
  const season = await requireSeason()
  const [entry, profile, photos, reports, consents] = await Promise.all([
    loadEntry(season),
    unwrap(api.GET('/me/profile')),
    unwrap(api.GET('/me/photos')),
    unwrap(api.GET('/me/reports')),
    unwrap(api.GET('/consents/current')),
  ])
  return { entry, profile, cover: photos.photos[0] ?? null, reports: reports.reports, retention: consents.documents.find((d) => d.kind === 'retention') ?? null }
}

type Confirm = 'cancel' | 'delete' | 'keep' | 'release'

const CONFIRM: Record<Confirm, { title: string; body: string; label: string; danger: boolean }> = {
  cancel: { title: '이번 시즌 참가를 취소할까요?', body: '이번 시즌 매칭에서 빠져요. 이미 받은 후보와 낸 순위는 쓰이지 않아요.', label: '참가 취소', danger: true },
  delete: {
    title: '탈퇴하고 데이터를 지울까요?',
    body: '프로필, 사진, 설문 답, 이번 시즌 기록을 지우고 되돌릴 수 없어요.\n신고와 차단 기록은 다시 가입해도 남아요.',
    label: '탈퇴하기',
    danger: true,
  },
  keep: {
    title: '프로필을 보관할까요?',
    body: '프로필, 사진, 연락처를 마지막 참가 뒤 1년 동안 보관해요. 다음 시즌에 다시 쓰지 않아도 돼요.\n그사이 언제든 보관을 멈출 수 있어요.',
    label: '동의하고 보관하기',
    danger: false,
  },
  release: { title: '보관을 멈출까요?', body: '프로필, 사진, 연락처를 시즌이 끝난 뒤 지워요. 지금 참가 중인 시즌에는 그대로 쓰여요.', label: '보관 멈추기', danger: false },
}

const REPORT_STATUS = { open: '접수됨', reviewing: '살펴보는 중', actioned: '조치했어요', dismissed: '조치하지 않았어요' } as const
const REPORT_REASON = { photo: '사진', fake_profile: '사실과 다른 프로필', abusive: '불쾌한 언행', no_show: '약속 불참', other: '그 밖의 문제' } as const

export function MeRoute() {
  const { entry, profile, cover, reports, retention } = useLoaderData<typeof meLoader>()
  const me = useMe()
  const season = useSeason()
  const navigate = useNavigate()
  const tabs = useTabs()
  const revalidator = useRevalidator()
  const { sheet, open, close } = useSheet()
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const { busy, error, clear, run } = useRun()
  const retained = me.consents.some((c) => c.kind === 'retention')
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
      case 'retention':
        return setConfirm(retained ? 'release' : 'keep')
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

  const shown = CONFIRM[confirm ?? 'cancel']

  const doConfirm = () =>
    run(async () => {
      if (confirm === 'cancel') {
        await unwrap(api.DELETE('/seasons/{season_id}/entry', { params: { path: sid(season) } }))
        setConfirm(null)
        navigate(paths.home, { replace: true })
      } else if (confirm === 'delete') {
        await unwrap(api.DELETE('/me'))
        navigate(paths.start, { replace: true })
      } else {
        if (confirm === 'keep' && retention) {
          await unwrap(api.POST('/me/consents', { body: { items: [{ kind: 'retention', version: retention.version }] } }))
        } else if (confirm === 'release') {
          await unwrap(api.DELETE('/me/consents/{kind}', { params: { path: { kind: 'retention' } } }))
        }
        await revalidator.revalidate()
        setConfirm(null)
      }
    })

  return (
    <>
      <MeScreen
        name={profile.display_name ?? '아직 이름이 없어요'}
        photo={cover}
        notifyLabel={me.notify_email ? '메일로 받기' : '받지 않기'}
        retentionLabel={retained ? '1년 보관' : '시즌이 끝나면 삭제'}
        dataNote="내려받기"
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
        title={shown.title}
        body={shown.body}
        confirmLabel={shown.label}
        danger={shown.danger}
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
