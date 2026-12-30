// 발표 뒤 화면 연결: S11 매칭 결과, S12/S12b 연락처 공개, S13 재매칭·미매칭, S16 피드백, S17 사진 결과.
import { useCallback, useState } from 'react'
import { redirect, useLoaderData, useNavigate, useRevalidator } from 'react-router'
import type { CandidateDetail, MatchDetail } from '../../api/types'
import { appearanceLabel } from '../../logic/appearance'
import { contactText } from '../../logic/format'
import { resultScreen } from '../../logic/home'
import { formatSeoul } from '../../logic/time'
import { tipFor } from '../../logic/tips'
import { CandidateScreen } from '../../screens/candidates'
import { ContactRevealScreen, FeedbackScreen, PhotoResultScreen, RematchScreen, ResultScreen } from '../../screens/match'
import { MessageScreen } from '../../screens/message'
import { ConfirmSheet, Toast } from '../../ui'
import { api, requireSeason, sid, unwrap } from '../api'
import { paths } from '../paths'
import { useBack, useRun, useSeason, useSheet } from '../session'
import { copyText, ReportFlow, SeasonRulesSheet } from './common'

async function loadMatch() {
  const season = await requireSeason()
  if (season.phase !== 'announced' && season.phase !== 'closed') throw redirect(paths.home)
  const match = await unwrap(api.GET('/seasons/{season_id}/match', { params: { path: sid(season) } }))
  return { season, match }
}

export async function matchLoader() {
  const { match } = await loadMatch()
  const photos = await unwrap(api.GET('/me/photos'))
  return { match, myPhoto: photos.photos[0] ?? null }
}

/** 상대 프로필을 후보 프로필 화면(S09) 모양으로 보여 주려고 맞춤 */
function partnerAsCandidate(m: MatchDetail): CandidateDetail {
  const p = m.partner
  return { ...p, display_order: 1, cover_photo: p.photos[0]!, viewed: true, interest_to_me: null }
}

export function MatchRoute() {
  const { match, myPhoto } = useLoaderData<typeof matchLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const revalidator = useRevalidator()
  const { sheet, open, close } = useSheet<'rules' | 'report' | 'profile'>()
  const [confirm, setConfirm] = useState<'accept' | 'decline' | null>(null)
  const [photoIndex, setPhotoIndex] = useState(0)
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const clearNote = useCallback(() => setNote(null), [])
  const { busy, error, clear, run } = useRun()
  const m = match.match
  const screen = resultScreen(match)
  const home = () => navigate(paths.home)

  // 상대 프로필(S11 의 '프로필')
  if (m && sheet === 'profile') {
    return (
      <CandidateScreen
        candidate={partnerAsCandidate(m)}
        index={1}
        total={1}
        photoIndex={photoIndex}
        onPhoto={setPhotoIndex}
        onPrev={close}
        onNext={close}
        onBack={close}
        onReport={() => open('report')}
      />
    )
  }

  const tags = m?.partner.common_answers.map((a) => a.tag) ?? []
  const report = m ? <ReportFlow targetId={m.partner.user_id} targetName={m.partner.display_name} onDone={setNote} /> : null

  if (screen === 'S11' && m) {
    const respond = (response: 'accept' | 'decline') =>
      run(async () => {
        await unwrap(api.POST('/matches/{match_id}/response', { params: { path: { match_id: m.id } }, body: { response } }))
        setConfirm(null)
        await revalidator.revalidate()
      })
    return (
      <>
        <ResultScreen
          seasonName={season.name}
          partnerName={m.partner.display_name}
          partnerAppearance={appearanceLabel(m.partner)}
          partnerPhoto={m.partner.photos[0] ?? null}
          partnerTone={0}
          tags={tags}
          acceptEnds={m.accept_deadline ? formatSeoul(m.accept_deadline, 'datetime') : ''}
          accepted={m.my_response === 'accepted'}
          busy={busy}
          onAccept={() => setConfirm('accept')}
          onDecline={() => setConfirm('decline')}
          onProfile={() => open('profile')}
          onBack={() => back(paths.home)}
          onReport={() => open('report')}
        />
        <ConfirmSheet
          open={confirm !== null}
          title={confirm === 'accept' ? `${m.partner.display_name} 님과의 만남을 수락할까요?` : '거절할까요?'}
          body={
            confirm === 'accept'
              ? '한 번 답하면 바꿀 수 없어요. 둘 다 수락하면 연락처가 열려요.'
              : '한 번 답하면 바꿀 수 없어요. 누가 거절했는지는 서로 알 수 없어요.'
          }
          confirmLabel={confirm === 'accept' ? '수락' : '거절'}
          danger={confirm === 'decline'}
          busy={busy}
          error={confirm ? error : null}
          onConfirm={() => confirm && void respond(confirm)}
          onClose={() => setConfirm(null)}
        />
        {report}
        <Toast message={confirm ? null : (error ?? note)} onClose={error ? clear : clearNote} />
      </>
    )
  }

  if ((screen === 'S12' || screen === 'S12b') && m?.contact) {
    const feedbackOpen = !!m.feedback_available_at && Date.now() >= Date.parse(m.feedback_available_at)
    return (
      <>
        <ContactRevealScreen
          mutual={screen === 'S12b'}
          partnerName={m.partner.display_name}
          partnerAppearance={appearanceLabel(m.partner)}
          myPhoto={myPhoto}
          partnerPhoto={m.partner.photos[0] ?? null}
          contactText={contactText(m.contact)}
          tags={tags}
          copied={copied}
          onCopy={() =>
            void copyText(contactText(m.contact!)).then((ok) => {
              setCopied(ok)
              if (!ok) setNote('복사하지 못했어요. 길게 눌러 직접 복사해 주세요.')
            })
          }
          onFeedback={feedbackOpen ? () => navigate(paths.feedback) : undefined}
          onHome={home}
          onBack={() => back(paths.home)}
          onReport={() => open('report')}
        />
        {report}
        <Toast message={note} onClose={clearNote} />
      </>
    )
  }

  // S13: 이어지지 않음, 짝 없음, 재매칭 발표 대기
  const optIn = (on: boolean) =>
    run(async () => {
      await unwrap(api.PATCH('/seasons/{season_id}/entry', { params: { path: sid(season) }, body: { rematch_opt_in: on } }))
      await revalidator.revalidate()
    })
  return (
    <>
      <RematchScreen
        kind={match.status === 'unmatched' ? 'unmatched' : 'not_connected'}
        rematch={match.rematch ? { date: formatSeoul(match.rematch.scheduled_at, 'datetime'), optedIn: match.rematch.opted_in } : null}
        onOptIn={(on) => !busy && void optIn(on)}
        onHome={home}
        onBack={() => back(paths.home)}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── S16 피드백 설문 ────────────────────────────────────

export async function feedbackLoader() {
  const season = await requireSeason()
  if (season.phase !== 'announced') throw redirect(paths.home)
  const feedback = await unwrap(api.GET('/seasons/{season_id}/feedback', { params: { path: sid(season) } }))
  if (Date.now() < Date.parse(feedback.available_at)) throw redirect(paths.home)
  return feedback
}

export function FeedbackRoute() {
  // 답에 따라 문항이 달라지므로(만났으면 '또 만나고 싶나요?') 저장할 때마다 응답으로 바꿉니다.
  const [feedback, setFeedback] = useState(useLoaderData<typeof feedbackLoader>())
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const questions = feedback.questions
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [text, setText] = useState(() => feedback.answers.find((a) => a.text)?.text ?? '')
  const [done, setDone] = useState(false)
  const { busy, error, run } = useRun()
  const q = questions[index]

  if (done || !q) {
    return (
      <MessageScreen
        eyebrow="THANK YOU"
        title={'들려줘서\n고마워요'}
        lead="답은 상대에게 보이지 않아요. 다음 시즌을 고치는 데만 써요."
        tip={tipFor('after', new Date())}
        primary={{ label: '홈으로', onClick: () => navigate(paths.home) }}
      />
    )
  }

  const go = (i: number, total: number) => {
    setPicked(null)
    if (i < total) setIndex(i)
    else setDone(true)
  }
  const save = (answer: { value?: number; text?: string }) =>
    run(async () => {
      const next = await unwrap(
        api.PUT('/seasons/{season_id}/feedback', { params: { path: sid(season) }, body: { answers: [{ question_key: q.key, ...answer }] } }),
      )
      setFeedback(next)
      go(index + 1, next.questions.length)
    })

  return (
    <FeedbackScreen
      index={index + 1}
      total={questions.length}
      prompt={q.prompt}
      kind={q.kind}
      options={q.options ?? []}
      selected={picked ?? feedback.answers.find((a) => a.question_key === q.key)?.value ?? null}
      text={text}
      busy={busy}
      error={error}
      onSelect={(v) => {
        if (busy) return
        setPicked(v)
        void save({ value: v })
      }}
      onText={setText}
      onNext={() => (text.trim() ? void save({ text: text.trim() }) : go(index + 1, questions.length))}
      onBack={() => (index > 0 ? go(index - 1, questions.length) : back(paths.home))}
    />
  )
}

// ─── S17 가장 많이 고른 내 사진 ─────────────────────────

export async function photoResultLoader() {
  const season = await requireSeason()
  if (season.phase !== 'announced') throw redirect(paths.home)
  const result = await unwrap(api.GET('/seasons/{season_id}/photo-result', { params: { path: sid(season) } }))
  if (Date.now() < Date.parse(result.available_at)) throw redirect(paths.home)
  return { photos: result.photos }
}

export function PhotoResultRoute() {
  const { photos } = useLoaderData<typeof photoResultLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  return (
    <PhotoResultScreen
      photos={photos}
      until={formatSeoul(season.schedule.purge_at, 'date')}
      tip={tipFor('after', new Date())}
      onHome={() => navigate(paths.home)}
      onBack={() => back(paths.home)}
    />
  )
}
