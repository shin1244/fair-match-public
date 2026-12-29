// 가입과 참가 신청 화면(S01~S05b, 설문, 연락처). 보여 주기만 하고, 값과 할 일은 props 로 받습니다.
import { useEffect, useId, useRef, useState } from 'react'
import { BODY_LABELS } from '../logic/appearance'
import { dropIndex, moveItem } from '../logic/photos'
import type { DistanceOption, RegionTab } from '../logic/distance'
import type { Contact, OrganizationKind, Photo as PhotoT, Region, Route, SurveyAnswerInput, SurveyQuestion } from './types'
import {
  Body,
  Button,
  ChoiceCard,
  Eyebrow,
  Fine,
  HeadRow,
  HelpButton,
  InputRow,
  Lead,
  Photo,
  Pill,
  PolaroidStack,
  Progress,
  RadioCard,
  Screen,
  Sheet,
  Stack,
  TextArea,
  Title,
  ToggleRow,
  TopBar,
  UnderlineInput,
} from '../ui'
import { CheckIcon, CloseIcon, PlusIcon } from '../ui/icons'
import { SourceLink } from './SourceLink'
import x from './screens.module.css'

/**
 * 가입부터 사전 지목까지의 진행 막대에 표시할 단계입니다.
 */
export const PROGRESS = {
  auth: 1,
  email: 2,
  verify: 3,
  age: 4,
  distance: 5,
  survey: 6,
  photos: 7,
  intro: 8,
  contact: 9,
  exclude: 10,
  crush: 11,
} as const
export const PROGRESS_TOTAL = 11

function OnboardingTop({ step, onBack, onRules }: { step: number; onBack?: () => void; onRules?: () => void }) {
  return (
    <>
      <TopBar onBack={onBack} right={onRules ? <HelpButton onClick={onRules} /> : undefined} />
      <Progress step={step} total={PROGRESS_TOTAL} />
    </>
  )
}

// ─── S01 시작 ───────────────────────────────────────────

export function StartScreen(p: {
  seasonName: string
  /** 모집 지역. 예: '구디·가디'. 따로 정하지 않은 시즌이면 null */
  recruitArea: string | null
  /** 예: '구디·가디 · 12월 27일 (일)까지 모집해요' */
  recruitNote: string
  onJoin: () => void
  onLogin: () => void
  onRules: () => void
}) {
  return (
    <Screen
      footer={
        <>
          <Fine align="center">
            {import.meta.env.DEV && import.meta.env.VITE_MOCK !== 'off'
              ? '체험용 데모예요. 실제 사진이나 연락처는 입력하지 마세요.'
              : p.recruitNote}
          </Fine>
          <Button onClick={p.onJoin}>참가 신청하기</Button>
          <Button variant="text" onClick={p.onLogin}>
            이미 가입했어요
          </Button>
        </>
      }
    >
      <Body top={12} gap={0}>
        <HeadRow
          left={<Eyebrow>{p.seasonName}</Eyebrow>}
          right={
            <div className={x.programLinks}>
              <SourceLink />
              <button type="button" onClick={p.onRules}>규칙</button>
            </div>
          }
        />
        <PolaroidStack
          height={300}
          cards={[
            { left: 18, top: 54, width: 128, photoHeight: 153, rotate: -8, tone: 1 },
            { left: 196, top: 62, width: 128, photoHeight: 153, rotate: 9, tone: 2 },
            { left: 93, top: 34, width: 156, photoHeight: 191, rotate: 2, tone: 0 },
          ]}
        />
        <Stack gap={12} style={{ paddingTop: 24 }}>
          <Title size={44}>{'한 시즌,\n한 사람.'}</Title>
          <Lead>
            {p.recruitArea ? `${p.recruitArea}에서 일하거나 사는\n사람들의 비영리 소개팅` : 'IT 업계 사람들과 이공계 대학생,\n그리고 그 친구들의 비영리 소개팅'}
          </Lead>
        </Stack>
      </Body>
    </Screen>
  )
}

// ─── S02 인증 방식 ───────────────────────────────────────

export function AuthRouteScreen(p: { onBack: () => void; onSelect: (route: Route) => void }) {
  return (
    <Screen top={<OnboardingTop step={PROGRESS.auth} onBack={p.onBack} />}>
      <Body gap={32}>
        <Title>{'어떻게\n오셨어요?'}</Title>
        <Stack gap={12}>
          <ChoiceCard title="IT 업계에서 일해요" sub="회사 이메일로 확인해요" onClick={() => p.onSelect('work')} />
          <ChoiceCard title="이공계 대학에 다녀요" sub="학교 이메일로 확인해요" onClick={() => p.onSelect('school')} />
          <ChoiceCard title="초대받아서 왔어요" sub="초대 코드로 확인해요" onClick={() => p.onSelect('invite')} />
        </Stack>
      </Body>
    </Screen>
  )
}

// ─── S02 위치 확인(모집 지역이 있는 시즌) ─────────────────

export type AreaState = 'ask' | 'checking' | 'outside' | 'imprecise' | 'denied' | 'unavailable'

function areaCopy(state: AreaState, area: string): { title: string; lead: string } {
  switch (state) {
    case 'ask':
    case 'checking':
      return { title: `지금\n${area}에 계세요?`, lead: `${area}에서 일하거나 사는 분만 참가할 수 있어요. 회사나 집에 있을 때 확인해 주세요.` }
    case 'outside':
      return { title: `지금은 ${area}\n밖에 계세요`, lead: '회사나 집에 있을 때 다시 확인해 주세요.' }
    case 'imprecise':
      return { title: '위치가\n정확하지 않아요', lead: '휴대폰 설정에서 정확한 위치를 켜고 다시 확인해 주세요. 컴퓨터라면 휴대폰으로 해 보세요.' }
    case 'denied':
      return { title: '위치 권한이\n꺼져 있어요', lead: '브라우저 설정에서 이 사이트의 위치 권한을 허용하고 다시 확인해 주세요.' }
    case 'unavailable':
      return { title: '위치를\n찾지 못했어요', lead: '와이파이를 켜거나 창가로 옮겨서 다시 확인해 주세요.' }
  }
}

export function AreaScreen(p: {
  /** 모집 지역 이름. 예: '구디·가디' */
  area: string
  state: AreaState
  onCheck: () => void
  /** 단추 아래의 글자 단추(데모에서 건너뛰기) */
  secondary?: { label: string; onClick: () => void }
  onBack: () => void
}) {
  const copy = areaCopy(p.state, p.area)
  const first = p.state === 'ask' || p.state === 'checking'
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.auth} onBack={p.onBack} />}
      footer={
        <>
          <Fine align="center">위치 좌표는 이 기기에서만 쓰고 서버로 보내지 않아요.</Fine>
          <Button onClick={p.onCheck} disabled={p.state === 'checking'}>
            {p.state === 'checking' ? '확인하고 있어요' : first ? '현재 위치로 확인하기' : '다시 확인하기'}
          </Button>
          {p.secondary && (
            <Button variant="text" onClick={p.secondary.onClick}>
              {p.secondary.label}
            </Button>
          )}
        </>
      }
    >
      <Body gap={12}>
        <div role="status">
          <Stack gap={12}>
            <Title>{copy.title}</Title>
            <Lead>{copy.lead}</Lead>
          </Stack>
        </div>
      </Body>
    </Screen>
  )
}

// ─── S02b 이메일 인증 ────────────────────────────────────

const EMAIL_COPY: Record<Route, { title: string; placeholder: string }> = {
  work: { title: '회사 이메일을\n알려 주세요', placeholder: 'name@company.example' },
  school: { title: '학교 이메일을\n알려 주세요', placeholder: 'name@school.example' },
  invite: { title: '이메일을\n알려 주세요', placeholder: 'name@example.com' },
  area: { title: '이메일을\n알려 주세요', placeholder: 'name@example.com' },
}

/**
 * 메일 주소를 받고(stage 'email'), 메일로 받은 6자리 코드를 받습니다(stage 'code').
 * 코드 입력 단계는 시안에 없어서 같은 모양으로 더했습니다.
 */
export function EmailScreen(p: {
  route: Route
  /** login 이면 '이미 가입했어요'(S01)에서 온 로그인. 진행 막대 없이 가입한 메일을 받습니다. */
  mode?: 'signup' | 'login'
  stage: 'email' | 'code'
  email: string
  code: string
  error?: string | null
  busy?: boolean
  onEmailChange: (v: string) => void
  onCodeChange: (v: string) => void
  onSend: () => void
  onVerify: () => void
  onResend: () => void
  onBack: () => void
}) {
  const login = p.mode === 'login'
  const copy = login ? { title: '가입한 메일을\n알려 주세요', placeholder: 'name@company.example' } : EMAIL_COPY[p.route]
  const isCode = p.stage === 'code'
  return (
    <Screen
      top={login ? <TopBar onBack={p.onBack} /> : <OnboardingTop step={PROGRESS.email} onBack={p.onBack} />}
      footer={
        isCode ? (
          <>
            <Button onClick={p.onVerify} disabled={p.busy || p.code.length !== 6}>
              확인
            </Button>
            <Button variant="text" onClick={p.onResend} disabled={p.busy}>
              메일 다시 받기
            </Button>
          </>
        ) : (
          <Button onClick={p.onSend} disabled={p.busy || p.email.length === 0}>
            {login ? '로그인 메일 받기' : '인증 메일 받기'}
          </Button>
        )
      }
    >
      <Body gap={28}>
        <Title>{isCode ? '메일로 받은\n여섯 자리를 넣어 주세요' : copy.title}</Title>
        <Stack gap={10}>
          {isCode ? (
            <UnderlineInput
              label="인증 코드"
              large
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={p.code}
              error={p.error}
              onChange={(e) => p.onCodeChange(e.currentTarget.value)}
            />
          ) : (
            <UnderlineInput
              label="이메일"
              large
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={copy.placeholder}
              value={p.email}
              error={p.error}
              onChange={(e) => p.onEmailChange(e.currentTarget.value)}
            />
          )}
          <Fine>
            {isCode
              ? `${p.email}로 보냈어요. 10분 안에 넣어 주세요.`
              : login
                ? '비밀번호 없이 메일로 받은 코드로 로그인해요.'
                : p.route === 'area'
                  ? '다른 참가자에게는 보이지 않아요. 회사 메일로 가입하면 같은 회사 사람을 후보에서 뺄 수 있어요.'
                  : '인증에만 써요. 다른 참가자에게는 보이지 않아요.'}
          </Fine>
        </Stack>
      </Body>
    </Screen>
  )
}

// ─── S02c 본인 인증 ──────────────────────────────────────

export function VerifyScreen(p: {
  agreed: boolean
  busy?: boolean
  error?: string | null
  onAgreedChange: (v: boolean) => void
  onViewTerms: () => void
  onVerify: () => void
  onBack: () => void
}) {
  const id = useId()
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.verify} onBack={p.onBack} />}
      footer={
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 13 }}>
            <input
              id={id}
              type="checkbox"
              checked={p.agreed}
              onChange={(e) => p.onAgreedChange(e.currentTarget.checked)}
              style={{ width: 22, height: 22, margin: 0, accentColor: 'var(--color-text)' }}
            />
            <label htmlFor={id} style={{ flex: 1 }}>
              참가 규칙과 개인정보 처리에 동의해요.
            </label>
            <button type="button" onClick={p.onViewTerms} style={{ height: 44, border: 0, background: 'none', padding: 0, fontSize: 13, textDecoration: 'underline' }}>
              전문 보기
            </button>
          </div>
          {p.error && <Fine>{p.error}</Fine>}
          <Button onClick={p.onVerify} disabled={!p.agreed || p.busy}>
            휴대폰으로 인증하기
          </Button>
        </>
      }
    >
      <Body gap={12}>
        <Title>{'본인 인증을\n할게요'}</Title>
        <Lead>{'만 19세 이상인지 확인해요.\n성별과 출생 연도는 인증 결과를 그대로 써요.'}</Lead>
      </Body>
    </Screen>
  )
}

// ─── S03 나이대 ─────────────────────────────────────────

export function AgeScreen(p: {
  min: number
  max: number
  youngest: number
  oldest: number
  /** 예: '1993년생부터 1999년생까지' (출생 연도 범위를 글로) */
  birthYearsLabel: string
  onChange: (youngest: number, oldest: number) => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  const span = p.max - p.min
  const left = ((p.youngest - p.min) / span) * 100
  const right = ((p.oldest - p.min) / span) * 100
  const ageText =
    p.youngest === p.min && p.oldest === p.max
      ? '나이 상관없어요'
      : `${p.youngest} – ${p.oldest}세${p.oldest === p.max ? ' 이상' : ''}`
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.age} onBack={p.onBack} onRules={p.onRules} />}
      footer={<Button onClick={p.onNext}>다음</Button>}
    >
      <Body gap={36}>
        <Title>{'어떤 나이대가\n좋아요?'}</Title>
        <Stack gap={4}>
          <div className={x.bigNumber} aria-live="polite">
            {ageText}
          </div>
          <Lead>{p.birthYearsLabel}</Lead>
        </Stack>
        <Stack gap={10}>
          <div className={x.range}>
            <span className={x.rangeTrack} />
            <span className={x.rangeFill} style={{ left: `${left}%`, width: `${right - left}%` }} />
            <input
              type="range"
              aria-label="가장 어린 나이"
              min={p.min}
              max={p.max}
              value={p.youngest}
              onChange={(e) => p.onChange(Math.min(Number(e.currentTarget.value), p.oldest), p.oldest)}
            />
            <input
              type="range"
              aria-label="가장 많은 나이"
              min={p.min}
              max={p.max}
              value={p.oldest}
              onChange={(e) => p.onChange(p.youngest, Math.max(Number(e.currentTarget.value), p.youngest))}
            />
          </div>
          <div className={x.rangeEnds}>
            <span>{p.min}세</span>
            <span>{p.max}세 이상</span>
          </div>
        </Stack>
        <Fine>서로의 나이대에 들어가야 후보가 돼요.</Fine>
      </Body>
    </Screen>
  )
}

// ─── S03b 거리 ──────────────────────────────────────────

export type { DistanceOption } from '../logic/distance'

const SHOWN_REGIONS = 6

export function DistanceScreen(p: {
  /** 예: '서울·경기·인천' */
  scopeLabel: string
  regionName: string | null
  options: DistanceOption[]
  selected: number | null
  onSelect: (level: DistanceOption['level']) => void
  onChangeRegion: () => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.distance} onBack={p.onBack} onRules={p.onRules} />}
      footer={
        <Button onClick={p.onNext} disabled={p.regionName === null || p.selected === null}>
          다음
        </Button>
      }
    >
      <Body gap={22}>
        <Title size={30}>{'어디까지\n만나러 갈 수 있어요?'}</Title>
        <button type="button" className={x.placeRow} onClick={p.onChangeRegion}>
          <span className={x.placeText}>
            <span className={x.placeSmall}>주로 지내는 곳 · {p.scopeLabel} 중에서</span>
            <span className={x.placeName}>{p.regionName ?? '골라 주세요'}</span>
          </span>
          <span className={x.placeAction}>{p.regionName ? '바꾸기' : '고르기'}</span>
        </button>
        <Stack gap={8}>
          {p.options.map((o) => (
            <RadioCard
              key={o.level}
              name="distance"
              checked={p.selected === o.level}
              title={o.label}
              note={o.note}
              onSelect={() => p.onSelect(o.level)}
            >
              {o.regions && o.regions.length > 0 && (
                <>
                  {o.regions.slice(0, SHOWN_REGIONS).map((r) => (
                    <Pill key={r}>{r}</Pill>
                  ))}
                  {o.regions.length > SHOWN_REGIONS && <Pill>외 {o.regions.length - SHOWN_REGIONS}곳</Pill>}
                </>
              )}
            </RadioCard>
          ))}
        </Stack>
        <Fine>가까울수록 후보가 8명보다 적을 수 있어요.</Fine>
      </Body>
    </Screen>
  )
}

/**
 * 지낼 곳 고르기(시트). 위에 시도 탭, 아래에 그 시도의 시군구.
 * 탭은 logic/distance.ts 의 regionTabs 가 만든 순서 그대로 받습니다.
 */
export function RegionSheet(p: {
  open: boolean
  tabs: RegionTab[]
  /** 지금 보고 있는 탭의 시도 코드 */
  tab: string
  selected: string | null
  busy?: boolean
  onTab: (sidoCode: string) => void
  onPick: (region: Region) => void
  onClose: () => void
}) {
  const current = p.tabs.find((t) => t.sidoCode === p.tab) ?? p.tabs[0]
  return (
    <Sheet open={p.open} title="주로 지내는 곳" onClose={p.onClose}>
      <Stack gap={16}>
        <div className={x.segments} role="group" aria-label="시도">
          {p.tabs.map((t) => (
            <button key={t.sidoCode} type="button" className={x.segment} aria-pressed={t.sidoCode === current?.sidoCode} onClick={() => p.onTab(t.sidoCode)}>
              {t.label}
            </button>
          ))}
        </div>
        <ul className={x.regionGrid} aria-label={`${current?.label ?? ''} 시군구`}>
          {current?.regions.map((r) => (
            <li key={r.code}>
              <button type="button" className={x.regionItem} aria-pressed={p.selected === r.code} disabled={p.busy} onClick={() => p.onPick(r)}>
                {r.short_name}
              </button>
            </li>
          ))}
        </ul>
        <Fine>후보에게는 구 이름만 보여요.</Fine>
      </Stack>
    </Sheet>
  )
}

// ─── 설문 (한 화면 한 문항) ──────────────────

/**
 * 설문 한 문항. 시안에 없어서 v4 모양(명조 제목, 고르기 카드, 검정 스위치)으로 새로 만들었습니다.
 * 조건 문항(kind 'condition')에만 '꼭 맞아야 해요' 스위치가 있고, 켜면 상대 답으로 괜찮은 것을 고릅니다.
 * 민감 문항(종교)은 답하지 않고 넘어갈 수 있고, 후보에게 숨길 수 있습니다.
 */
export function SurveyScreen(p: {
  index: number
  total: number
  question: SurveyQuestion
  answer: SurveyAnswerInput | null
  onValue: (value: number) => void
  onMustMatch: (on: boolean) => void
  onToggleAccept: (value: number) => void
  onHidden: (hidden: boolean) => void
  onNext: () => void
  onSkip?: () => void
  onBack: () => void
  onRules: () => void
}) {
  const q = p.question
  const a = p.answer
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.survey} onBack={p.onBack} onRules={p.onRules} />}
      footer={
        <>
          <Button onClick={p.onNext} disabled={a === null || (a.must_match && a.accept.length === 0)}>
            다음
          </Button>
          {q.sensitive && p.onSkip && (
            <Button variant="text" onClick={p.onSkip}>
              답하지 않을게요
            </Button>
          )}
        </>
      }
    >
      <Body gap={24} top={28}>
        <Stack gap={10}>
          <Eyebrow>
            {p.index} / {p.total}
          </Eyebrow>
          <Title size={28}>{q.prompt}</Title>
        </Stack>
        <Stack gap={8}>
          {q.options.map((o) => (
            <RadioCard
              key={o.value}
              name={`q-${q.key}`}
              checked={a?.value === o.value}
              title={o.label}
              onSelect={() => p.onValue(o.value)}
            />
          ))}
        </Stack>
        {q.kind === 'condition' && a && (
          <Stack gap={4}>
            <ToggleRow
              label="꼭 맞아야 해요"
              sub="켜면 아래 답을 고른 사람만 후보가 돼요"
              checked={a.must_match}
              onChange={p.onMustMatch}
              plain={!a.must_match}
            />
            {a.must_match && (
              <div className={x.segments} role="group" aria-label="괜찮은 상대 답" style={{ paddingTop: 12 }}>
                {q.options.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={x.segment}
                    aria-pressed={a.accept.includes(o.value)}
                    onClick={() => p.onToggleAccept(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            )}
          </Stack>
        )}
        {q.sensitive && a && (
          <ToggleRow label="후보에게 숨기기" checked={a.hidden ?? false} onChange={p.onHidden} plain />
        )}
      </Body>
    </Screen>
  )
}

// ─── S04 사진 ───────────────────────────────────────────

const GRID_GAP = 8
const GRID_ROW = 140
const GRID_COLS = 3
const LONG_PRESS_MS = 350

/**
 * 사진 고르기. 길게 눌러 끌면 순서가 바뀝니다. 마우스는 누른 채 움직이면 바로 끌립니다.
 * 끌기가 어려운 사람을 위해 사진에 초점을 두고 화살표 키로도 옮길 수 있습니다. 첫 장이 대표 사진입니다.
 */
export function PhotosScreen(p: {
  photos: PhotoT[]
  max: number
  min: number
  busy?: boolean
  error?: string | null
  /** 지울 수 있는지(참가를 마친 뒤에는 최소 장수 아래로 못 줄임) */
  canRemove: boolean
  /** 아래 단추 글. 온보딩은 '다음', 내 정보에서 고칠 때는 '저장' */
  nextLabel?: string
  onAdd: (file: File) => void
  onReorder: (photoIds: string[]) => void
  onRemove: (photoId: string) => void
  onNext: () => void
  onBack: () => void
  onRules?: () => void
}) {
  const ids = p.photos.map((ph) => ph.id)
  const { order, dragId, offset, gridRef, handlers, announce } = usePhotoDrag(ids, p.onReorder)
  const byId = new Map(p.photos.map((ph) => [ph.id, ph]))
  const empty = Math.max(0, p.max - p.photos.length)
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.photos} onBack={p.onBack} onRules={p.onRules} />}
      footer={
        <Button onClick={p.onNext} disabled={p.busy || p.photos.length < p.min}>
          {p.nextLabel ?? '다음'}
        </Button>
      }
    >
      <Body gap={24}>
        <Stack gap={12}>
          <Title>{'사진을\n골라 주세요'}</Title>
          <Lead>
            얼굴이 나온 사진 {p.min}~{p.max}장. 후보 8명에게만 보여요.
            {p.photos.length > 1 && ' 길게 눌러 끌면 순서가 바뀌어요.'}
          </Lead>
        </Stack>
        <div ref={gridRef} className={x.photoGrid}>
          {order.map((id, i) => {
            const ph = byId.get(id)
            if (!ph) return null
            const dragging = dragId === id
            return (
              <div
                key={id}
                className={x.photoCell}
                data-dragging={dragging || undefined}
                style={dragging ? { transform: `translate(${offset.x}px, ${offset.y}px) scale(1.04)` } : undefined}
                {...handlers(id)}
              >
                <button
                  type="button"
                  className={x.photoHandle}
                  aria-label={`${i === 0 ? '대표 사진' : `사진 ${i + 1}`}. 화살표 키로 순서를 바꿔요`}
                  onKeyDown={(e) => {
                    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0
                    if (!step) return
                    e.preventDefault()
                    const to = i + step
                    if (to < 0 || to >= ids.length) return
                    p.onReorder(moveItem(ids, i, to))
                    announce(`${to + 1}번째로 옮겼어요${to === 0 ? '. 대표 사진이에요' : ''}`)
                  }}
                >
                  <Photo photo={ph} tone={i} />
                </button>
                {i === 0 && <span className={x.coverTag}>대표</span>}
                {p.canRemove && !dragId && (
                  <button type="button" className={x.removePhoto} aria-label={`사진 ${i + 1} 지우기`} disabled={p.busy} onClick={() => p.onRemove(id)}>
                    <CloseIcon size={16} />
                  </button>
                )}
              </div>
            )
          })}
          {Array.from({ length: empty }, (_, i) => (
            <label key={`add-${i}`} className={x.addCell} aria-label="사진 추가">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="visually-hidden"
                disabled={p.busy}
                onChange={(e) => {
                  const f = e.currentTarget.files?.[0]
                  if (f) p.onAdd(f)
                  e.currentTarget.value = ''
                }}
              />
              <PlusIcon size={22} />
            </label>
          ))}
        </div>
        {p.error && <Fine>{p.error}</Fine>}
      </Body>
    </Screen>
  )
}

/**
 * 사진 끌어 옮기기. 칸 위치는 격자 크기(3열, 140px 줄, 8px 간격)로 계산해서
 * 끄는 동안 바뀐 순서를 바로 보여 주고, 손을 떼면 onReorder 를 한 번 부릅니다.
 */
function usePhotoDrag(ids: string[], onReorder: (ids: string[]) => void) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: string; order: string[]; pointer: { x: number; y: number } } | null>(null)
  const grab = useRef<{ id: string; pointerId: number; x: number; y: number; dx: number; dy: number; el: HTMLElement; touch: boolean; timer?: number } | null>(null)
  const dragging = useRef(false)
  const liveRef = useRef<HTMLSpanElement | null>(null)

  // 끄는 동안 화면이 스크롤되지 않게(touchmove 는 passive 가 아니어야 막을 수 있음)
  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const stop = (e: TouchEvent) => {
      if (dragging.current) e.preventDefault()
    }
    el.addEventListener('touchmove', stop, { passive: false })
    return () => el.removeEventListener('touchmove', stop)
  }, [])

  // 화면 읽기 프로그램에 옮긴 결과를 알려 주는 자리
  useEffect(() => {
    const span = document.createElement('span')
    span.className = 'visually-hidden'
    span.setAttribute('aria-live', 'polite')
    document.body.appendChild(span)
    liveRef.current = span
    return () => span.remove()
  }, [])

  function slots(): { left: number; top: number; width: number; height: number }[] {
    const g = gridRef.current
    if (!g) return []
    const r = g.getBoundingClientRect()
    const w = (r.width - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS
    return ids.map((_, i) => ({
      left: r.left + (i % GRID_COLS) * (w + GRID_GAP),
      top: r.top + Math.floor(i / GRID_COLS) * (GRID_ROW + GRID_GAP),
      width: w,
      height: GRID_ROW,
    }))
  }

  function begin() {
    const g = grab.current
    if (!g) return
    dragging.current = true
    g.el.setPointerCapture?.(g.pointerId)
    navigator.vibrate?.(10)
    setDrag({ id: g.id, order: ids, pointer: { x: g.x, y: g.y } })
  }

  function end(commit: boolean) {
    const g = grab.current
    if (g?.timer) clearTimeout(g.timer)
    grab.current = null
    if (dragging.current && drag && commit && drag.order.join() !== ids.join()) onReorder(drag.order)
    dragging.current = false
    setDrag(null)
  }

  const handlers = (id: string) => ({
    onPointerDown(e: React.PointerEvent<HTMLElement>) {
      if (e.button !== 0 || (e.target as HTMLElement).closest(`.${x.removePhoto}`)) return
      const rect = e.currentTarget.getBoundingClientRect()
      const touch = e.pointerType !== 'mouse'
      grab.current = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, dx: e.clientX - rect.left, dy: e.clientY - rect.top, el: e.currentTarget, touch }
      if (touch) grab.current.timer = window.setTimeout(begin, LONG_PRESS_MS)
    },
    onPointerMove(e: React.PointerEvent<HTMLElement>) {
      const g = grab.current
      if (!g || g.pointerId !== e.pointerId) return
      if (!dragging.current) {
        const moved = Math.hypot(e.clientX - g.x, e.clientY - g.y)
        if (g.touch && moved > 8) end(false) // 길게 누르기 전에 움직이면 스크롤로 봄
        else if (!g.touch && moved > 4) begin()
        return
      }
      const point = { x: e.clientX, y: e.clientY }
      setDrag((d) => {
        if (!d) return d
        const to = dropIndex(point, slots())
        const from = d.order.indexOf(d.id)
        return { ...d, pointer: point, order: to >= 0 && to !== from ? moveItem(d.order, from, to) : d.order }
      })
    },
    onPointerUp() {
      end(true)
    },
    onPointerCancel() {
      end(false)
    },
    onContextMenu(e: React.MouseEvent) {
      e.preventDefault() // 길게 누를 때 뜨는 메뉴 막기
    },
  })

  // 끌고 있는 칸은 지금 자리 기준으로 손가락을 따라가게 옮겨 그립니다.
  let offset = { x: 0, y: 0 }
  if (drag && grab.current) {
    const slot = slots()[drag.order.indexOf(drag.id)]
    if (slot) offset = { x: drag.pointer.x - grab.current.dx - slot.left, y: drag.pointer.y - grab.current.dy - slot.top }
  }

  return {
    order: drag?.order ?? ids,
    dragId: drag?.id ?? null,
    offset,
    gridRef,
    handlers,
    announce: (msg: string) => {
      if (liveRef.current) liveRef.current.textContent = msg
    },
  }
}

// ─── S04b 소개 ──────────────────────────────────────────

export type ProfileField = 'display_name' | 'height_cm' | 'body_type' | 'headline' | 'intro'

export function IntroScreen(p: {
  displayName: string
  heightCm: string
  bodyType: string
  headline: string
  intro: string
  errors?: Partial<Record<ProfileField, string>>
  onChange: (field: ProfileField, value: string) => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.intro} onBack={p.onBack} onRules={p.onRules} />}
      footer={<Button onClick={p.onNext}>다음</Button>}
    >
      <Body gap={20}>
        <Title>{'어떤 사람인지\n들려주세요'}</Title>
        <UnderlineInput
          label="이름"
          large
          strong
          placeholder="후보에게 보일 이름"
          value={p.displayName}
          error={p.errors?.display_name}
          onChange={(e) => p.onChange('display_name', e.currentTarget.value)}
        />
        <Stack gap={8}>
          <div className={x.appearanceFields}>
            <label>
              키 (cm)
              <input
                inputMode="numeric"
                placeholder="172"
                required
                value={p.heightCm}
                aria-invalid={p.errors?.height_cm ? true : undefined}
                onChange={(e) => p.onChange('height_cm', e.currentTarget.value)}
              />
              {p.errors?.height_cm && <span role="alert">{p.errors.height_cm}</span>}
            </label>
            <label>
              체형
              <select
                required
                value={p.bodyType}
                aria-invalid={p.errors?.body_type ? true : undefined}
                onChange={(e) => p.onChange('body_type', e.currentTarget.value)}
              >
                <option value="" disabled>선택해 주세요</option>
                {Object.entries(BODY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              {p.errors?.body_type && <span role="alert">{p.errors.body_type}</span>}
            </label>
          </div>
          <Fine>배정된 후보와 매칭 상대에게 사진과 함께 키와 체형이 처음부터 보여요.</Fine>
        </Stack>
        <UnderlineInput
          label="하는 일이나 전공"
          placeholder="하는 일이나 전공 한 줄 (선택)"
          value={p.headline}
          error={p.errors?.headline}
          onChange={(e) => p.onChange('headline', e.currentTarget.value)}
        />
        <TextArea
          label="소개"
          placeholder="요즘 빠져 있는 것, 주말을 보내는 방식처럼 대화 거리가 될 이야기"
          value={p.intro}
          error={p.errors?.intro}
          onChange={(e) => p.onChange('intro', e.currentTarget.value)}
        />
      </Body>
    </Screen>
  )
}

// ─── 연락처 ──────────────────────────────

const CONTACT_KINDS: { kind: Contact['kind']; label: string; placeholder: string }[] = [
  { kind: 'phone', label: '전화번호', placeholder: '010-0000-0000' },
  { kind: 'kakao', label: '카카오톡 ID', placeholder: '카카오톡 ID' },
  { kind: 'instagram', label: '인스타그램', placeholder: '@아이디' },
  { kind: 'other', label: '그 밖의 것', placeholder: '연락할 수 있는 방법' },
]

/**
 * 연락처 받기. 상호 호감 쌍은 발표 때 바로 열리므로 참가 확정 전에 받아야 해서 S04b 뒤에 넣었습니다.
 * 시안에 없어서 새로 만든 화면입니다.
 */
export function ContactScreen(p: {
  kind: Contact['kind']
  value: string
  error?: string | null
  onKind: (k: Contact['kind']) => void
  onValue: (v: string) => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  const current = CONTACT_KINDS.find((k) => k.kind === p.kind) ?? CONTACT_KINDS[0]!
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.contact} onBack={p.onBack} onRules={p.onRules} />}
      footer={
        <Button onClick={p.onNext} disabled={p.value.trim() === ''}>
          다음
        </Button>
      }
    >
      <Body gap={24}>
        <Stack gap={12}>
          <Title>{'연락처를\n남겨 주세요'}</Title>
          <Lead>이어진 상대에게만 보여요. 매칭되지 않으면 아무에게도 보이지 않아요.</Lead>
        </Stack>
        <div className={x.segments} role="group" aria-label="연락처 종류">
          {CONTACT_KINDS.map((k) => (
            <button key={k.kind} type="button" className={x.segment} aria-pressed={p.kind === k.kind} onClick={() => p.onKind(k.kind)}>
              {k.label}
            </button>
          ))}
        </div>
        <UnderlineInput
          label={current.label}
          large
          placeholder={current.placeholder}
          inputMode={p.kind === 'phone' ? 'tel' : 'text'}
          value={p.value}
          error={p.error}
          onChange={(e) => p.onValue(e.currentTarget.value)}
        />
      </Body>
    </Screen>
  )
}

// ─── S05 피하고 싶은 사람 ────────────────────────────────

export function ExcludeScreen(p: {
  /** 소속 인증이 없으면(초대 경로, 개인 메일) null: 같은 소속 스위치를 숨깁니다 */
  orgKind: OrganizationKind | null
  excludeSameOrg: boolean
  phone: string
  error?: string | null
  /** 화면용으로 가린 번호. 예: '010-****-1234' */
  excluded: { id: number; masked: string }[]
  onExcludeSameOrg: (v: boolean) => void
  onPhone: (v: string) => void
  onAdd: () => void
  onRemove: (id: number) => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.exclude} onBack={p.onBack} onRules={p.onRules} />}
      footer={<Button onClick={p.onNext}>다음</Button>}
    >
      <Body gap={24}>
        <Stack gap={12}>
          <Title size={30}>{'마주치고 싶지 않은\n사람이 있나요?'}</Title>
          <Lead>서로 후보에 나오지 않아요. 상대는 알 수 없어요.</Lead>
        </Stack>
        <div>
          {p.orgKind && (
            <ToggleRow
              label={p.orgKind === 'school' ? '같은 학교 사람 모두' : '같은 회사 사람 모두'}
              checked={p.excludeSameOrg}
              onChange={p.onExcludeSameOrg}
            />
          )}
          <div style={{ paddingTop: 8 }}>
            <InputRow>
              <UnderlineInput
                label="전화번호"
                type="tel"
                inputMode="tel"
                placeholder="전화번호"
                value={p.phone}
                error={p.error}
                onChange={(e) => p.onPhone(e.currentTarget.value)}
              />
              <Button variant="ink" size="small" onClick={p.onAdd} disabled={p.phone.trim() === ''}>
                추가
              </Button>
            </InputRow>
          </div>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {p.excluded.map((e) => (
              <li key={e.id} className={x.maskedRow}>
                <span>{e.masked}</span>
                <button type="button" className={x.removeButton} onClick={() => p.onRemove(e.id)}>
                  삭제
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Body>
    </Screen>
  )
}

// ─── S05b 만나고 싶었던 사람(어두운 화면) ─────────────────

export function CrushScreen(p: {
  /** 세 자리. 적은 자리는 가린 번호, 빈 자리는 null */
  slots: (string | null)[]
  /** 번호를 넣는 중인 자리(1~3). 아니면 null */
  editing: number | null
  phone: string
  error?: string | null
  busy?: boolean
  onOpen: (position: number) => void
  onRemove: (position: number) => void
  onPhone: (v: string) => void
  onSave: () => void
  onCancel: () => void
  onComplete: () => void
  onSkip: () => void
  onBack: () => void
}) {
  const [agreed, setAgreed] = useState(false)
  return (
    <Screen
      tone="dark"
      top={<OnboardingTop step={PROGRESS.crush} onBack={p.onBack} />}
      footer={
        <>
          <Button variant="white" onClick={p.onComplete} disabled={p.busy}>
            참가 신청 완료
          </Button>
          {p.slots.every((hint) => hint === null) && (
            <Button variant="text" onClick={p.onSkip} disabled={p.busy}>
              없어요, 건너뛸게요
            </Button>
          )}
        </>
      }
    >
      <Body gap={40}>
        <Stack gap={14}>
          <Eyebrow color="var(--color-dark-accent)">SECRET</Eyebrow>
          <Title size={30} color="#FFFFFF">
            {'사실, 만나고 싶었던\n사람이 있나요?'}
          </Title>
          <Lead>{'만나고 싶은 순서대로 최대 세 명까지 적어 주세요. 서로 적은 사람이 여럿이면 두 분의 순위를 함께 봐요.\n한쪽만 적으면 상대에게 알리지 않아요.'}</Lead>
        </Stack>
        <div className={x.crushRow}>
          {p.slots.map((hint, i) => (
            <div key={i} className={x.crushSlot}>
              {hint ? (
                <button type="button" className={x.crushFilled} disabled={p.busy} aria-label={`${i + 1}순위 ${hint} 지우기`} onClick={() => p.onRemove(i + 1)}>
                  <CheckIcon size={30} />
                </button>
              ) : (
                <button
                  type="button"
                  className={x.crushEmpty}
                  disabled={p.busy}
                  aria-label={`${i + 1}순위 전화번호로 추가`}
                  onClick={() => {
                    setAgreed(false)
                    p.onOpen(i + 1)
                  }}
                >
                  <PlusIcon size={26} />
                </button>
              )}
              <span className={x.crushHint}>{i + 1}순위</span>
              {hint && <span className={x.crushHint}>{hint}</span>}
            </div>
          ))}
        </div>
      </Body>
      <Sheet open={p.editing !== null} title="전화번호로 적기" onClose={p.onCancel}>
        <Stack gap={16} style={{ paddingTop: 8 }}>
          <Lead color="var(--color-text-sub)">
            서로 적은 사람은 일반 후보보다 먼저 매칭해요. 나이·거리·설문 조건은 적용하지 않지만 제외하거나 차단한 사람과는 연결되지 않아요.
          </Lead>
          <UnderlineInput
            label="전화번호"
            type="tel"
            inputMode="tel"
            placeholder="010-0000-0000"
            value={p.phone}
            error={p.error}
            onChange={(e) => {
              setAgreed(false)
              p.onPhone(e.currentTarget.value)
            }}
          />
          <label className={x.crushConsent}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} />
            이 사람과 우선 매칭되면 추가 수락 없이 발표 날 서로의 연락처를 공개하는 데 동의해요.
          </label>
          <Button variant="ink" onClick={p.onSave} disabled={!agreed || p.busy || p.phone.trim() === ''}>
            {p.editing}순위로 적기
          </Button>
        </Stack>
      </Sheet>
    </Screen>
  )
}
