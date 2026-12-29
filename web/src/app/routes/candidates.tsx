// 후보와 순위 화면 연결: S08/S08d 후보 여덟 명, S08c 관심 보내기, S09 후보 프로필, S10 순위 정하기.
import { useCallback, useEffect, useState } from 'react'
import { redirect, useBlocker, useLoaderData, useNavigate, useRevalidator, type LoaderFunctionArgs } from 'react-router'
import type { CandidateSummary, RankedCandidate } from '../../api/types'
import { candidatesNote } from '../../logic/format'
import { dropGonePhotos, initBoard, isChanged, missingPick, pickPhoto, place, poolOf, rankedOf, toRankingInput, unplace } from '../../logic/ranking'
import { ddayLabel, formatSeoul } from '../../logic/time'
import { CandidateScreen, CandidatesScreen, InterestScreen, PhotoPickSheet, RankScreen, type RankPerson } from '../../screens/candidates'
import { ConfirmSheet, Toast } from '../../ui'
import { api, isCode, requireSeason, sid, unwrap } from '../api'
import { paths } from '../paths'
import { useBack, useRun, useSeason, useSheet } from '../session'
import { ReportFlow, SeasonRulesSheet } from './common'

/** 후보 목록(display_order 순서). 모집 중이면 서버가 phase_closed 로 막고, 오류 화면이 홈으로 보냅니다. */
async function loadCandidates() {
  const season = await requireSeason()
  const list = await unwrap(api.GET('/seasons/{season_id}/candidates', { params: { path: sid(season) } }))
  return { season, list: { ...list, candidates: [...list.candidates].sort((a, b) => a.display_order - b.display_order) } }
}

// ─── S08 / S08d 후보 여덟 명 ─────────────────────────────

export async function candidatesLoader() {
  const { season, list } = await loadCandidates()
  const interest = season.phase === 'browsing' ? await unwrap(api.GET('/seasons/{season_id}/interest', { params: { path: sid(season) } })) : null
  return { list, interestSent: !!interest?.to_user_id }
}

export function CandidatesRoute() {
  const { list, interestSent } = useLoaderData<typeof candidatesLoader>()
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const { open } = useSheet()
  const browsing = season.phase === 'browsing'
  return (
    <>
      <CandidatesScreen
        candidates={list.candidates}
        footerNote={candidatesNote(season.phase, list.viewed_count, interestSent, ddayLabel(list.deadline, new Date()))}
        actionLabel={browsing ? (interestSent ? '관심 바꾸기' : '관심 보낼 사람 고르기') : '순위 정하기'}
        onAction={() => navigate(browsing ? paths.interest : paths.ranking)}
        onOpen={(id) => navigate(paths.candidate(id))}
        onBack={() => back(paths.home)}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
    </>
  )
}

// ─── S08c 관심 보내기 ───────────────────────────────────

export async function interestLoader() {
  const { season, list } = await loadCandidates()
  if (season.phase !== 'browsing') throw redirect(paths.candidates)
  const interest = await unwrap(api.GET('/seasons/{season_id}/interest', { params: { path: sid(season) } }))
  return { list, interest }
}

export function InterestRoute() {
  const { list, interest } = useLoaderData<typeof interestLoader>()
  const season = useSeason()
  const back = useBack()
  const { open } = useSheet()
  const [selected, setSelected] = useState<string | null>(interest.to_user_id)
  const { busy, error, clear, run } = useRun()
  const path = { params: { path: sid(season) } }
  const done = () => back(paths.candidates)
  return (
    <>
      <InterestScreen
        candidates={list.candidates}
        selectedId={selected}
        interestEnds={formatSeoul(interest.editable_until, 'datetime')}
        busy={busy}
        onSelect={setSelected}
        onSend={() =>
          selected &&
          void run(async () => {
            await unwrap(api.PUT('/seasons/{season_id}/interest', { ...path, body: { to_user_id: selected } }))
            done()
          })
        }
        onSkip={() =>
          void run(async () => {
            if (interest.to_user_id) await unwrap(api.DELETE('/seasons/{season_id}/interest', path))
            done()
          })
        }
        onBack={done}
        onRules={() => open('rules')}
      />
      <SeasonRulesSheet />
      <Toast message={error} onClose={clear} />
    </>
  )
}

// ─── S09 후보 프로필 ────────────────────────────────────

export async function candidateLoader({ params }: LoaderFunctionArgs) {
  const { season, list } = await loadCandidates()
  const userId = params.userId ?? ''
  const detail = await unwrap(api.GET('/seasons/{season_id}/candidates/{user_id}', { params: { path: { ...sid(season), user_id: userId } } }))
  return { list, detail }
}

export function CandidateRoute() {
  const { list, detail } = useLoaderData<typeof candidateLoader>()
  return <CandidateView key={detail.user_id} list={list.candidates} detail={detail} />
}

function CandidateView({ list, detail }: Pick<Awaited<ReturnType<typeof candidateLoader>>, 'detail'> & { list: CandidateSummary[] }) {
  const season = useSeason()
  const navigate = useNavigate()
  const back = useBack()
  const { open } = useSheet()
  const [photoIndex, setPhotoIndex] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const clearNote = useCallback(() => setNote(null), [])
  const i = list.findIndex((c) => c.user_id === detail.user_id)

  // 처음 열어 본 프로필이면 '봤어요' 기록(나에게만 보이고 매칭에는 쓰지 않음). 실패해도 화면은 그대로
  useEffect(() => {
    if (detail.viewed) return
    void api.POST('/seasons/{season_id}/candidates/{user_id}/viewed', { params: { path: { ...sid(season), user_id: detail.user_id } } })
  }, [detail.user_id, detail.viewed, season])

  const go = (to: CandidateSummary | undefined) => (to ? navigate(paths.candidate(to.user_id), { replace: true }) : back(paths.candidates))
  return (
    <>
      <CandidateScreen
        candidate={detail}
        index={i + 1}
        total={list.length}
        photoIndex={photoIndex}
        onPhoto={setPhotoIndex}
        onPrev={() => go(list[i - 1])}
        onNext={() => go(list[i + 1])}
        onBack={() => back(paths.candidates)}
        onReport={() => open('report')}
      />
      <ReportFlow targetId={detail.user_id} targetName={detail.display_name} onDone={setNote} />
      <Toast message={note} onClose={clearNote} />
    </>
  )
}

// ─── S10 순위 정하기 ────────────────────────────────────

export async function rankingLoader() {
  const { season, list } = await loadCandidates()
  if (season.phase !== 'ranking') throw redirect(paths.candidates)
  const [ranking, ...people] = await Promise.all([
    unwrap(api.GET('/seasons/{season_id}/ranking', { params: { path: sid(season) } })),
    // 순위에 넣을 때 고를 사진. 목록에는 대표 사진만 있습니다.
    ...list.candidates.map((c) => unwrap(api.GET('/seasons/{season_id}/candidates/{user_id}', { params: { path: { ...sid(season), user_id: c.user_id } } }))),
  ])
  return { people, ranking }
}

/**
 * '순위 제출'을 눌러야 저장합니다. 바꾸고 제출하지 않은 채 다른 화면으로 가면 한 번 묻습니다.
 * 사람을 꽂을 때 가장 괜찮은 사진을 한 장 고릅니다. 뺐다가 다시 꽂을 때는 전에 고른 사진을 그대로 씁니다.
 */
export function RankingRoute() {
  const { people, ranking } = useLoaderData<typeof rankingLoader>()
  const season = useSeason()
  const back = useBack()
  const revalidator = useRevalidator()
  const { sheet, open, close } = useSheet<'rules' | 'photo'>()
  const [kept, setBoard] = useState(() => initBoard(people, ranking.items))
  // 후보를 다시 불러왔을 때 그사이 지워진 사진을 고른 것은 비웁니다.
  const board = dropGonePhotos(kept, people)
  const [saved, setSaved] = useState<readonly RankedCandidate[]>(() => rankedOf(board))
  /** 사진을 고르는 중인 사람 */
  const [picking, setPicking] = useState<string | null>(null)
  const [submittedAt, setSubmittedAt] = useState(ranking.submitted_at)
  const [note, setNote] = useState<string | null>(null)
  const clearNote = useCallback(() => setNote(null), [])
  const { busy, error, clear, run } = useRun()
  const changed = isChanged(board, saved)

  const blocker = useBlocker(({ currentLocation, nextLocation }) => changed && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault() // 새로고침·창 닫기 때 브라우저가 묻게
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const byId = new Map(people.map((c) => [c.user_id, c]))
  const person = (id: string): RankPerson => {
    const c = byId.get(id)!
    const photo = c.photos.find((p) => p.id === board.picks[id]) ?? c.cover_photo
    return { userId: id, name: c.display_name, photo, tone: c.display_order - 1, interestToMe: c.interest_to_me === true }
  }

  const askPhoto = (id: string) => {
    setPicking(id)
    open('photo')
  }
  const target = picking ? byId.get(picking) : undefined

  const submit = () => {
    if (busy) return
    if (submittedAt && !changed) return back(paths.home)
    const missing = missingPick(board)
    if (missing) return askPhoto(missing)
    void run(async () => {
      try {
        const r = await unwrap(api.PUT('/seasons/{season_id}/ranking', { params: { path: sid(season) }, body: toRankingInput(board) }))
        setSaved(r.items)
        setSubmittedAt(r.submitted_at)
        setNote('순위를 냈어요. 마감 전에는 언제든 바꿀 수 있어요.')
      } catch (e) {
        // 그사이 상대가 사진을 지웠으면 후보를 다시 불러와, 비어 있는 사람부터 다시 고르게 합니다.
        if (isCode(e, 'photo_unavailable')) await revalidator.revalidate()
        throw e
      }
    })
  }

  return (
    <>
      <RankScreen
        placed={board.placed.map(person)}
        pool={poolOf(board).map(person)}
        slots={people.length}
        deadlineNote={`순위 마감 ${ddayLabel(ranking.editable_until, new Date())} · 그 전엔 언제든 바꿀 수 있어요`}
        submitLabel={!submittedAt ? '순위 제출' : changed ? '바꾼 순위 제출' : '제출했어요'}
        busy={busy}
        onPlace={(id) => (board.picks[id] ? setBoard(place(board, id)) : askPhoto(id))}
        onEdit={askPhoto}
        onSubmit={submit}
        onBack={() => back(paths.home)}
        onRules={() => open('rules')}
      />
      {target && (
        <PhotoPickSheet
          open={sheet === 'photo'}
          name={target.display_name}
          photos={target.photos}
          tone={target.display_order - 1}
          selectedId={board.picks[target.user_id] ?? null}
          onPick={(photoId) => {
            setBoard(pickPhoto(board, target.user_id, photoId))
            close()
          }}
          onRemove={
            board.placed.includes(target.user_id)
              ? () => {
                  setBoard(unplace(board, target.user_id))
                  close()
                }
              : undefined
          }
          onClose={close}
        />
      )}
      <ConfirmSheet
        open={blocker.state === 'blocked'}
        title="제출하지 않고 나갈까요?"
        body={'바꾼 순위는 저장되지 않아요.\n마감 전에 다시 와서 제출할 수 있어요.'}
        confirmLabel="나가기"
        cancelLabel="계속 고르기"
        danger
        onConfirm={() => blocker.proceed?.()}
        onClose={() => blocker.reset?.()}
      />
      <SeasonRulesSheet />
      <Toast message={error ?? note} onClose={error ? clear : clearNote} />
    </>
  )
}
