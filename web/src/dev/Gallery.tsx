// 화면 갤러리(개발용). 예시 데이터로 화면을 하나씩 띄워 시안과 비교합니다.
// 위쪽 '목 서버로 눌러 보기'는 실제 화면(불러오기·제출)을 시나리오 상태에서 시작합니다.
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import type { Contact, ReportReason, SurveyAnswerInput } from '../api/types'
import { paths } from '../app/paths'
import { appearanceLabel } from '../logic/appearance'
import type { HomeState } from '../logic/home'
import { initBoard, place, poolOf, unplace, type RankBoard } from '../logic/ranking'
import { AGE_MAX, AGE_MIN, agesToBirthYears, maskPhone, normalizePhone } from '../logic/validate'
import {
  makeCandidateDetail,
  makeCandidates,
  silhouette,
  SURVEY_EXAMPLES,
} from '../mocks/fixtures'
import { CandidateScreen, CandidatesScreen, InterestScreen, RankScreen, RulesSheet, type RankPerson } from '../screens/candidates'
import { HomeScreen, InviteScreen, MeScreen, ScheduleSheet, type HomeDates } from '../screens/home'
import { ContactRevealScreen, FeedbackScreen, RematchScreen, ReportSheet, ResultScreen } from '../screens/match'
import {
  AgeScreen,
  AreaScreen,
  type AreaState,
  AuthRouteScreen,
  ContactScreen,
  CrushScreen,
  DistanceScreen,
  EmailScreen,
  ExcludeScreen,
  IntroScreen,
  PhotosScreen,
  StartScreen,
  SurveyScreen,
  VerifyScreen,
} from '../screens/onboarding'
import type { Tab } from '../ui'
import { SCENARIOS, MOCK_CODE, MOCK_EMAIL } from '../mocks/scenarios'
import g from './gallery.module.css'

// ─── 예시 값 ────────────────────────────────────────────

const AREA = '구디·가디'

const DATES: HomeDates = {
  dday: 'D-2',
  recruitEnds: '12월 27일 (일) 오후 9시',
  interestEnds: '12월 30일 (수) 오후 9시',
  rankEnds: '1월 2일 (토) 오후 9시',
  announce: '1월 3일 (일) 오후 8시',
}
const SEASON = 'SEASON 01'
const TAGS = ['주말엔 집에서', '연락은 하루 한두 번', '술은 가끔']
const noop = () => {}

/**
 * 아직 구현하지 않은 로직을 부르면 화면 위에 알려 줍니다.
 * 그리는 도중에도 부를 수 있도록 알림은 그리기가 끝난 뒤(microtask)에 띄웁니다.
 */
function useAttempt() {
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 3500)
    return () => clearTimeout(t)
  }, [note])
  function attempt<T>(fn: () => T, fallback: T): T {
    try {
      return fn()
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      queueMicrotask(() => setNote(msg))
      return fallback
    }
  }
  const banner = note ? (
    <div className={g.banner} role="status">
      {note}
    </div>
  ) : null
  return { attempt, banner }
}

function useGo() {
  const navigate = useNavigate()
  return (id: string) => navigate(`/dev/${id}`)
}

function useTabs(): (t: Tab) => void {
  const go = useGo()
  return (t) => go(t === 'home' ? 'S06' : t === 'invite' ? 'S07' : 'S15')
}

// ─── 화면별 예시 ─────────────────────────────────────────

function S01() {
  const go = useGo()
  return <StartScreen seasonName={SEASON} recruitArea={AREA} recruitNote={`${AREA} · ${DATES.recruitEnds}까지 모집해요`} onJoin={() => go('S02-area')} onLogin={() => go('S02b')} onRules={() => go('S08b')} />
}

function S02() {
  const go = useGo()
  return <AuthRouteScreen onBack={() => go('S01')} onSelect={() => go('S02b')} />
}

function S02Area({ state = 'ask' }: { state?: AreaState }) {
  const go = useGo()
  return <AreaScreen area={AREA} state={state} onCheck={() => go('S02b')} onBack={() => go('S01')} />
}

function S02b() {
  const go = useGo()
  const [stage, setStage] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  return (
    <EmailScreen
      route="area"
      stage={stage}
      email={email}
      code={code}
      onEmailChange={setEmail}
      onCodeChange={(v) => setCode(v.replace(/\D/g, ''))}
      onSend={() => setStage('code')}
      onVerify={() => go('S02c')}
      onResend={noop}
      onBack={() => (stage === 'code' ? setStage('email') : go('S02-area'))}
    />
  )
}

function S02c() {
  const go = useGo()
  const [agreed, setAgreed] = useState(false)
  return <VerifyScreen agreed={agreed} onAgreedChange={setAgreed} onViewTerms={noop} onVerify={() => go('S03')} onBack={() => go('S02b')} />
}

function S03() {
  const go = useGo()
  const { attempt, banner } = useAttempt()
  const [r, setR] = useState({ youngest: 27, oldest: 33 })
  const years = attempt(() => agesToBirthYears(r.youngest, r.oldest, 2026), null)
  const label = !years
    ? '1993년생부터 1999년생까지'
    : years.birth_year_min === null && years.birth_year_max === null
      ? '나이 제한 없어요'
      : [years.birth_year_min && `${years.birth_year_min}년생부터`, years.birth_year_max && `${years.birth_year_max}년생까지`].filter(Boolean).join(' ')
  return (
    <>
      {banner}
      <AgeScreen
        min={AGE_MIN}
        max={AGE_MAX}
        youngest={r.youngest}
        oldest={r.oldest}
        birthYearsLabel={label}
        onChange={(youngest, oldest) => setR({ youngest, oldest })}
        onNext={() => go('S03b')}
        onBack={() => go('S02c')}
        onRules={() => go('S08b')}
      />
    </>
  )
}

function S03b() {
  const go = useGo()
  const [level, setLevel] = useState<number | null>(3)
  return (
    <DistanceScreen
      scopeLabel="서울·경기·인천"
      regionName="성남시 분당구"
      selected={level}
      options={[
        { level: 1, label: '가까운 게 좋아요', note: '같은 구', regions: ['분당구'] },
        { level: 2, label: '이웃 동네까지 괜찮아요', note: '맞닿은 구', regions: ['분당구', '수정구', '중원구', '수지구', '기흥구'] },
        { level: 3, label: '대중교통으로 짧게', note: '30분 안쪽', regions: ['분당구', '수정구', '중원구', '수지구', '기흥구', '서초구', '강남구', '송파구', '처인구'] },
        { level: 4, label: '조금 멀어도 괜찮아요', note: '1시간 안쪽', regions: ['분당구', '수정구', '중원구', '수지구', '기흥구', '서초구', '강남구', '송파구', '처인구', '용산구', '동작구', '관악구', '광진구', '성동구', '강동구', '하남시', '과천시', '의왕시', '안양시 동안구', '광주시'] },
        { level: 5, label: '멀어도 좋아요', note: '수도권 어디든', regions: null },
      ]}
      onSelect={setLevel}
      onChangeRegion={noop}
      onNext={() => go('survey')}
      onBack={() => go('S03')}
      onRules={() => go('S08b')}
    />
  )
}

function Survey() {
  const go = useGo()
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<Record<string, SurveyAnswerInput>>({})
  const q = SURVEY_EXAMPLES[i]!
  const a = answers[q.key] ?? null
  const set = (next: Partial<SurveyAnswerInput>) =>
    setAnswers((all) => ({ ...all, [q.key]: { value: 0, must_match: false, accept: [], hidden: false, ...all[q.key], ...next } }))
  return (
    <SurveyScreen
      index={i + 1}
      total={12}
      question={q}
      answer={a}
      onValue={(value) => set({ value })}
      onMustMatch={(on) => set({ must_match: on, accept: on && a ? [a.value] : [] })}
      onToggleAccept={(v) => a && set({ accept: a.accept.includes(v) ? a.accept.filter((x) => x !== v) : [...a.accept, v] })}
      onHidden={(hidden) => set({ hidden })}
      onNext={() => (i + 1 < SURVEY_EXAMPLES.length ? setI(i + 1) : go('S04'))}
      onSkip={() => (i + 1 < SURVEY_EXAMPLES.length ? setI(i + 1) : go('S04'))}
      onBack={() => (i > 0 ? setI(i - 1) : go('S03b'))}
      onRules={() => go('S08b')}
    />
  )
}

function S04() {
  const go = useGo()
  const [photos, setPhotos] = useState([0, 3, 4].map((t, i) => ({ ...silhouette(t), position: i + 1 })))
  return (
    <PhotosScreen
      photos={photos}
      min={3}
      max={6}
      canRemove
      onAdd={(f) => setPhotos((ps) => [...ps, { ...silhouette(ps.length), id: `${f.name}-${ps.length}`, url: URL.createObjectURL(f), position: ps.length + 1 }])}
      onReorder={(ids) => setPhotos((ps) => ids.map((id, i) => ({ ...ps.find((x) => x.id === id)!, position: i + 1 })))}
      onRemove={(id) => setPhotos((ps) => ps.filter((x) => x.id !== id))}
      onNext={() => go('S04b')}
      onBack={() => go('survey')}
      onRules={() => go('S08b')}
    />
  )
}

function S04b() {
  const go = useGo()
  const [v, setV] = useState({ display_name: '', height_cm: '', body_type: '', headline: '', intro: '' })
  return <IntroScreen displayName={v.display_name} heightCm={v.height_cm} bodyType={v.body_type} headline={v.headline} intro={v.intro} onChange={(f, value) => setV((o) => ({ ...o, [f]: value }))} onNext={() => go('contact')} onBack={() => go('S04')} onRules={() => go('S08b')} />
}

function ContactDemo() {
  const go = useGo()
  const [kind, setKind] = useState<Contact['kind']>('kakao')
  const [value, setValue] = useState('')
  return <ContactScreen kind={kind} value={value} onKind={setKind} onValue={setValue} onNext={() => go('S05')} onBack={() => go('S04b')} onRules={() => go('S08b')} />
}

function S05() {
  const go = useGo()
  const { attempt, banner } = useAttempt()
  const [same, setSame] = useState(true)
  const [phone, setPhone] = useState('')
  const [list, setList] = useState([{ id: 1, masked: '010-****-1234' }])
  return (
    <>
      {banner}
      <ExcludeScreen
        orgKind="company"
        excludeSameOrg={same}
        phone={phone}
        excluded={list}
        onExcludeSameOrg={setSame}
        onPhone={setPhone}
        onAdd={() => {
          const n = attempt(() => normalizePhone(phone), null)
          if (!n) return
          setList((l) => [...l, { id: l.length + 1, masked: attempt(() => maskPhone(n.slice(-4)), '010-****-????') }])
          setPhone('')
        }}
        onRemove={(id) => setList((l) => l.filter((e) => e.id !== id))}
        onNext={() => go('S05b')}
        onBack={() => go('contact')}
        onRules={() => go('S08b')}
      />
    </>
  )
}

function S05b() {
  const go = useGo()
  const [slots, setSlots] = useState<(string | null)[]>(['010-****-5678', null, null])
  const [editing, setEditing] = useState<number | null>(null)
  const [phone, setPhone] = useState('')
  return (
    <CrushScreen
      slots={slots}
      editing={editing}
      phone={phone}
      onOpen={setEditing}
      onRemove={(pos) => setSlots((s) => s.map((v, i) => (i === pos - 1 ? null : v)))}
      onPhone={setPhone}
      onSave={() => {
        const pos = editing
        if (pos) setSlots((s) => s.map((v, i) => (i === pos - 1 ? `010-****-${phone.replace(/\D/g, '').slice(-4)}` : v)))
        setEditing(null)
        setPhone('')
      }}
      onCancel={() => setEditing(null)}
      onComplete={() => go('S06')}
      onSkip={() => go('S06')}
      onBack={() => go('S05')}
    />
  )
}

function Home({ state }: { state: HomeState }) {
  const go = useGo()
  const onTab = useTabs()
  const next: Partial<Record<HomeState['kind'], string>> = { browse: 'S08', rank: 'S10', recruiting: 'S07', result: 'S11', onboarding: 'S03', join: 'S01' }
  return (
    <HomeScreen
      seasonName={SEASON}
      userName="도윤"
      state={state}
      dates={state.kind === 'waiting_announce' || state.kind === 'preparing' ? { ...DATES, dday: null } : DATES}
      scheduleNote="발표 1월 3일 (일)"
      invitesOpen={state.kind === 'recruiting' && state.canInvite}
      onAction={() => go(next[state.kind] ?? 'S06')}
      onSchedule={() => go('S06b')}
      onTab={onTab}
    />
  )
}

function S06b() {
  const go = useGo()
  return (
    <SheetBackdrop>
      <ScheduleSheet
        open
        title="시즌 1 일정"
        onClose={() => go('S06')}
        statsNote="참가자 [N]명 · 여 [a] · 남 [b] · 예상 매칭 확률 [p]%"
        items={[
          { title: '모집', sub: `${DATES.recruitEnds} 마감`, state: 'done' },
          { title: '둘러보기와 관심 보내기', sub: `${DATES.interestEnds}까지`, state: 'done' },
          { title: '순위 정하기', sub: `${DATES.rankEnds}까지`, state: 'now' },
          { title: '매칭 발표', sub: `${DATES.announce}, 모두에게 같은 시각에`, state: 'later' },
          { title: '수락', sub: '발표 후 48시간', state: 'later' },
          { title: '재매칭', sub: '수락 마감 후 3일 안', state: 'later' },
        ]}
      />
    </SheetBackdrop>
  )
}

function S07() {
  const go = useGo()
  const onTab = useTabs()
  return (
    <InviteScreen
      seasonName={SEASON}
      shortageNote="지금은 여성 참가자가 부족해요."
      main={{ genderLabel: '여성', remaining: 3 }}
      other={{ genderLabel: '남성', remaining: 1 }}
      invitedCount={1}
      onCopy={noop}
      onOther={noop}
      onInvited={noop}
      onRules={() => go('S08b')}
      onTab={onTab}
    />
  )
}

function S08({ revealed }: { revealed: boolean }) {
  const go = useGo()
  const list = makeCandidates({ revealed })
  return (
    <CandidatesScreen
      candidates={list}
      footerNote={revealed ? '순위 마감 D-2' : '세 명을 봤어요 · 관심 마감 D-2'}
      actionLabel={revealed ? '순위 정하기' : '관심 보낼 사람 고르기'}
      onAction={() => go(revealed ? 'S10' : 'S08c')}
      onOpen={() => go('S09')}
      onBack={() => go('S06')}
      onRules={() => go('S08b')}
    />
  )
}

function S08b() {
  const go = useGo()
  return (
    <SheetBackdrop>
      <RulesSheet open interestEnds={DATES.interestEnds} invitesOpen={false} onClose={() => go('S08')} onMore={noop} />
    </SheetBackdrop>
  )
}

function S08c() {
  const go = useGo()
  const [sel, setSel] = useState<string | null>(makeCandidates()[2]!.user_id)
  return (
    <InterestScreen
      candidates={makeCandidates()}
      selectedId={sel}
      interestEnds={DATES.interestEnds}
      onSelect={(id) => setSel((cur) => (cur === id ? null : id))}
      onSend={() => go('S08d')}
      onSkip={() => go('S06')}
      onBack={() => go('S08')}
      onRules={() => go('S08b')}
    />
  )
}

function S09() {
  const go = useGo()
  const [i, setI] = useState(2)
  const [photo, setPhoto] = useState(0)
  return (
    <CandidateScreen
      candidate={makeCandidateDetail(i)}
      index={i + 1}
      total={8}
      photoIndex={photo}
      onPhoto={setPhoto}
      onPrev={() => {
        setI(Math.max(0, i - 1))
        setPhoto(0)
      }}
      onNext={() => {
        if (i >= 7) return go('S08')
        setI(i + 1)
        setPhoto(0)
      }}
      onBack={() => go('S08')}
      onReport={() => go('S14')}
    />
  )
}

function S10() {
  const go = useGo()
  const { attempt, banner } = useAttempt()
  const list = makeCandidates({ revealed: true })
  const fallback: RankBoard = { order: list.map((c) => c.user_id), placed: [2, 0, 5, 7, 3].map((i) => list[i]!.user_id) }
  const [board, setBoard] = useState<RankBoard>(() => fallback)
  const person = (id: string): RankPerson => {
    const c = list.find((x) => x.user_id === id)!
    return { userId: id, name: c.display_name, photo: c.cover_photo, tone: c.display_order - 1, interestToMe: c.interest_to_me === true }
  }
  const pool = attempt(() => poolOf(board), board.order.filter((id) => !board.placed.includes(id)))
  return (
    <>
      {banner}
      <RankScreen
        placed={board.placed.map(person)}
        pool={pool.map(person)}
        slots={list.length}
        deadlineNote="순위 마감 D-2 · 그 전엔 언제든 바꿀 수 있어요"
        submitLabel="순위 제출"
        onPlace={(id) => setBoard((b) => attempt(() => place(b, id), b))}
        onUnplace={(id) => setBoard((b) => attempt(() => unplace(b, id), b))}
        onSubmit={() => go('S06')}
        onBack={() => go('S08d')}
        onRules={() => go('S08b')}
      />
      <button type="button" className={g.reset} onClick={() => setBoard((b) => attempt(() => initBoard(list, []), b))}>
        initBoard(후보, [])
      </button>
    </>
  )
}

function S11() {
  const go = useGo()
  const [accepted, setAccepted] = useState(false)
  const partner = makeCandidateDetail(0)
  return (
    <ResultScreen
      seasonName={SEASON}
      partnerName={partner.display_name}
      partnerAppearance={appearanceLabel(partner)}
      partnerPhoto={null}
      partnerTone={0}
      tags={TAGS}
      acceptEnds="1월 5일 (화) 오후 8시"
      accepted={accepted}
      onAccept={() => setAccepted(true)}
      onDecline={() => go('S13')}
      onProfile={() => go('S09')}
      onBack={() => go('S06')}
      onReport={() => go('S14')}
    />
  )
}

function S12({ mutual }: { mutual: boolean }) {
  const go = useGo()
  const [copied, setCopied] = useState(false)
  return (
    <ContactRevealScreen
      mutual={mutual}
      partnerName="서연"
      partnerAppearance={appearanceLabel(makeCandidateDetail(0))}
      myPhoto={null}
      partnerPhoto={null}
      contactText="[전화번호 또는 메신저 ID]"
      tags={TAGS}
      copied={copied}
      onCopy={() => setCopied(true)}
      onHome={() => go('S06')}
      onBack={() => go('S06')}
      onReport={() => go('S14')}
    />
  )
}

function S13({ unmatched }: { unmatched?: boolean }) {
  const go = useGo()
  const [on, setOn] = useState(true)
  return (
    <RematchScreen
      kind={unmatched ? 'unmatched' : 'not_connected'}
      rematch={unmatched ? null : { date: '1월 6일 (수) 오후 8시', optedIn: on }}
      onOptIn={setOn}
      onHome={() => go('S06')}
      onBack={() => go('S06')}
      onRules={() => go('S08b')}
    />
  )
}

function S14() {
  const go = useGo()
  const [reason, setReason] = useState<ReportReason | null>('photo')
  const [detail, setDetail] = useState('')
  const [block, setBlock] = useState(true)
  return (
    <SheetBackdrop>
      <ReportSheet
        open
        targetName="하린"
        reason={reason}
        detail={detail}
        block={block}
        onReason={setReason}
        onDetail={setDetail}
        onBlock={setBlock}
        onSubmit={() => go('S09')}
        onClose={() => go('S09')}
      />
    </SheetBackdrop>
  )
}

function S15() {
  const onTab = useTabs()
  return <MeScreen name="도윤" verifiedNote="본인 인증 · 회사 인증 완료" photo={null} notifyLabel="이메일" dataNote="시즌이 끝나면 삭제" invitesOpen={false} onItem={noop} onCancelEntry={noop} onDeleteAccount={noop} onTab={onTab} />
}

function S16() {
  const go = useGo()
  const [sel, setSel] = useState<number | null>(null)
  return (
    <FeedbackScreen
      index={1}
      total={4}
      prompt={'서연 님과\n연락해 봤나요?'}
      options={[
        { value: 1, label: '네, 연락했어요' },
        { value: 0, label: '아직이요' },
      ]}
      selected={sel}
      onSelect={setSel}
      onBack={() => go('S12')}
    />
  )
}

/** 시트 화면을 갤러리에서 볼 때 뒤에 깔 빈 화면 */
function SheetBackdrop({ children }: { children: ReactNode }) {
  return <div style={{ minHeight: '100dvh', background: 'var(--color-scrim)' }}>{children}</div>
}

// ─── 목록 ───────────────────────────────────────────────

interface Entry {
  id: string
  name: string
  /** 앱에서 쓸 주소 */
  path: string
  /** 시안에 없어서 새로 만든 화면 */
  added?: boolean
  render: () => ReactNode
}

const ENTRIES: { group: string; items: Entry[] }[] = [
  {
    group: '가입과 참가 신청',
    items: [
      { id: 'S01', name: '시작', path: paths.start, render: () => <S01 /> },
      { id: 'S02-area', name: '위치 확인', path: paths.join, added: true, render: () => <S02Area /> },
      { id: 'S02-area-outside', name: '위치 확인 (지역 밖)', path: paths.join, added: true, render: () => <S02Area state="outside" /> },
      { id: 'S02-area-imprecise', name: '위치 확인 (오차가 큼)', path: paths.join, added: true, render: () => <S02Area state="imprecise" /> },
      { id: 'S02-area-denied', name: '위치 확인 (권한 꺼짐)', path: paths.join, added: true, render: () => <S02Area state="denied" /> },
      { id: 'S02-area-unavailable', name: '위치 확인 (찾지 못함)', path: paths.join, added: true, render: () => <S02Area state="unavailable" /> },
      { id: 'S02', name: '인증 방식 (모집 지역이 없는 시즌)', path: paths.join, render: () => <S02 /> },
      { id: 'S02b', name: '이메일 인증 (코드 입력 단계 추가)', path: paths.joinEmail, render: () => <S02b /> },
      { id: 'S02c', name: '본인 인증', path: paths.verify, render: () => <S02c /> },
      { id: 'S03', name: '나이대', path: paths.age, render: () => <S03 /> },
      { id: 'S03b', name: '거리', path: paths.distance, render: () => <S03b /> },
      { id: 'survey', name: '설문 한 문항', path: paths.survey(1), added: true, render: () => <Survey /> },
      { id: 'S04', name: '사진', path: paths.photos, render: () => <S04 /> },
      { id: 'S04b', name: '소개 (한 줄 칸 추가)', path: paths.intro, render: () => <S04b /> },
      { id: 'contact', name: '연락처', path: paths.contact, added: true, render: () => <ContactDemo /> },
      { id: 'S05', name: '피하고 싶은 사람', path: paths.exclude, render: () => <S05 /> },
      { id: 'S05b', name: '만나고 싶었던 사람', path: paths.crush, render: () => <S05b /> },
    ],
  },
  {
    group: '홈',
    items: [
      { id: 'S06', name: '홈 (둘러보기)', path: paths.home, render: () => <Home state={{ kind: 'browse', deadline: '', candidates: 8, viewed: 3, interestSent: false }} /> },
      { id: 'home-recruiting', name: '홈 (모집 중)', path: paths.home, added: true, render: () => <Home state={{ kind: 'recruiting', recruitEndsAt: '', canInvite: false }} /> },
      { id: 'home-preparing', name: '홈 (모집 마감 뒤 준비 중)', path: paths.home, added: true, render: () => <Home state={{ kind: 'preparing', after: 'recruit' }} /> },
      { id: 'home-rank', name: '홈 (순위 정하기)', path: paths.home, added: true, render: () => <Home state={{ kind: 'rank', deadline: '', candidates: 8, submitted: false, count: 0 }} /> },
      { id: 'home-waiting', name: '홈 (발표를 기다려 주세요)', path: paths.home, added: true, render: () => <Home state={{ kind: 'waiting_announce', announceAt: '' }} /> },
      { id: 'home-result', name: '홈 (발표 뒤)', path: paths.home, added: true, render: () => <Home state={{ kind: 'result' }} /> },
      { id: 'home-out', name: '홈 (추첨에서 빠짐)', path: paths.home, added: true, render: () => <Home state={{ kind: 'out', reason: 'waitlisted' }} /> },
      { id: 'S06b', name: '시즌 일정 (시트)', path: `${paths.home}?sheet=schedule`, render: () => <S06b /> },
      { id: 'S07', name: '초대 (참가자 초대를 연 시즌)', path: paths.invites, render: () => <S07 /> },
      { id: 'S15', name: '내 정보와 데이터', path: paths.me, render: () => <S15 /> },
    ],
  },
  {
    group: '후보와 순위',
    items: [
      { id: 'S08', name: '후보 여덟 명', path: paths.candidates, render: () => <S08 revealed={false} /> },
      { id: 'S08b', name: '규칙 (시트)', path: `${paths.candidates}?sheet=rules`, render: () => <S08b /> },
      { id: 'S08c', name: '관심 보내기', path: paths.interest, render: () => <S08c /> },
      { id: 'S08d', name: '후보 여덟 명 (관심 공개 뒤)', path: paths.candidates, render: () => <S08 revealed /> },
      { id: 'S09', name: '후보 프로필', path: paths.candidate(':id'), render: () => <S09 /> },
      { id: 'S10', name: '순위 정하기', path: paths.ranking, render: () => <S10 /> },
    ],
  },
  {
    group: '발표 뒤',
    items: [
      { id: 'S11', name: '매칭 결과', path: paths.match, render: () => <S11 /> },
      { id: 'S12', name: '연락처 공개', path: paths.match, render: () => <S12 mutual={false} /> },
      { id: 'S12b', name: '연락처 공개 (상호 호감)', path: paths.match, render: () => <S12 mutual /> },
      { id: 'S13', name: '재매칭', path: paths.match, render: () => <S13 /> },
      { id: 'S13-unmatched', name: '미매칭', path: paths.match, added: true, render: () => <S13 unmatched /> },
      { id: 'S14', name: '신고 (시트)', path: `${paths.candidate(':id')}?sheet=report`, render: () => <S14 /> },
      { id: 'S16', name: '피드백 설문', path: paths.feedback, render: () => <S16 /> },
    ],
  },
]

const ALL = ENTRIES.flatMap((g) => g.items)

export function GalleryIndex() {
  return (
    <main className={g.index}>
      <h1 className={g.h1}>화면 갤러리</h1>
      <p className={g.note}>
        예시 데이터로 띄운 화면입니다. 시안은 <code>design/screens</code>, 주소는 앱에서 쓸 자리입니다. <span className={g.added}>새 화면</span>은 시안에 없어서 v4 모양으로 새로 만든 것입니다.
      </p>
      <section>
        <h2 className={g.h2}>목 서버로 눌러 보기</h2>
        <p className={g.note}>
          실제 화면을 시나리오 상태에서 시작합니다(새로고침해도 이어짐). 메일 <code>{MOCK_EMAIL}</code>, 인증 코드 <code>{MOCK_CODE}</code>.
        </p>
        <ul className={g.list}>
          {Object.entries(SCENARIOS).map(([name, sc]) => (
            <li key={name}>
              <a href={`${['visitor', 'returning'].includes(name) ? '/' : '/home'}?scenario=${name}`} className={g.row}>
                <span className={g.id}>{name}</span>
                <span className={g.name}>{sc.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
      {ENTRIES.map((grp) => (
        <section key={grp.group}>
          <h2 className={g.h2}>{grp.group}</h2>
          <ul className={g.list}>
            {grp.items.map((e) => (
              <li key={e.id}>
                <Link to={`/dev/${e.id}`} className={g.row}>
                  <span className={g.id}>{e.id}</span>
                  <span className={g.name}>
                    {e.name} {e.added && <span className={g.added}>새 화면</span>}
                  </span>
                  <code className={g.path}>{e.path}</code>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}

export function GalleryScreen() {
  const { id } = useParams()
  const entry = ALL.find((e) => e.id === id)
  if (!entry) return <GalleryIndex />
  return (
    <>
      {entry.render()}
      <Link to="/dev" className={g.back}>
        화면 목록
      </Link>
    </>
  )
}
