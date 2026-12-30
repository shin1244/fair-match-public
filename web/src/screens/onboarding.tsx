// 가입과 참가 신청 화면(S01~S05b, 동의, 설문, 연락처). 보여 주기만 하고, 값과 할 일은 props 로 받습니다.
import { useEffect, useRef, useState } from 'react'
import { BODY_LABELS } from '../logic/appearance'
import { dropIndex, moveItem } from '../logic/photos'
import { genderLabel } from '../logic/format'
import { RECRUIT_AGE_MAX, RECRUIT_AGE_MIN } from '../logic/signup'
import type { Tip } from '../logic/tips'
import type { ConsentKind, Contact, Gender, Photo as PhotoT, SurveyAnswerInput, SurveyQuestion } from './types'
import {
  Body,
  Button,
  Eyebrow,
  Fine,
  HeadRow,
  HelpButton,
  InputRow,
  Lead,
  Photo,
  PolaroidStack,
  Progress,
  RadioCard,
  Screen,
  SectionLabel,
  Sheet,
  Stack,
  TextArea,
  TipSlot,
  Title,
  ToggleRow,
  TopBar,
  UnderlineInput,
} from '../ui'
import { CloudCounts } from '../ui/CloudCounts'
import { CheckIcon, CloseIcon, PlusIcon } from '../ui/icons'
import { DEMO, DEMO_CODE } from '../app/demo'
import { SourceLink } from './SourceLink'
import x from './screens.module.css'

/**
 * 가입부터 사전 지목까지의 진행 막대에 표시할 단계입니다.
 */
export const PROGRESS = {
  area: 1,
  info: 2,
  phone: 3,
  age: 4,
  survey: 5,
  photos: 6,
  intro: 7,
  contact: 8,
  exclude: 9,
  crush: 10,
} as const
export const PROGRESS_TOTAL = 10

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
  /** 모집 지역. 예: '구디·가디' */
  recruitArea: string
  /** 예: '구디·가디 · 12월 27일 (일)까지 모집해요' */
  recruitNote: string
  /** 참가를 마친 사람 수. 아무도 없으면 숫자 대신 사진 장식을 보여 줍니다 */
  women: number
  men: number
  onJoin: () => void
  onLogin: () => void
  onRules: () => void
}) {
  return (
    <Screen
      footer={
        <>
          <Fine align="center">
            {DEMO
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
        {p.women + p.men > 0 ? (
          <CloudCounts women={p.women} men={p.men} />
        ) : (
          <PolaroidStack
            height={300}
            cards={[
              { left: 18, top: 54, width: 128, photoHeight: 153, rotate: -8, tone: 1 },
              { left: 196, top: 62, width: 128, photoHeight: 153, rotate: 9, tone: 2 },
              { left: 93, top: 34, width: 156, photoHeight: 191, rotate: 2, tone: 0 },
            ]}
          />
        )}
        <Stack gap={12} style={{ paddingTop: 24 }}>
          <Title size={44}>{'한 시즌,\n한 사람.'}</Title>
          <Lead>{`${p.recruitArea}에서 일하거나 사는\n20·30대의 비영리 소개팅`}</Lead>
        </Stack>
      </Body>
    </Screen>
  )
}

// ─── S02 위치 확인 ─────────────────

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
  tip?: Tip | null
  onBack: () => void
}) {
  const copy = areaCopy(p.state, p.area)
  const first = p.state === 'ask' || p.state === 'checking'
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.area} onBack={p.onBack} />}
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
        {first && <TipSlot tip={p.tip} />}
      </Body>
    </Screen>
  )
}

// ─── S02b 가입 정보 ──────────────────────────────────────

/** 동의 한 줄. 문서는 '전문 보기'로 엽니다. */
export interface ConsentRow {
  kind: ConsentKind
  title: string
  required: boolean
  checked: boolean
}

function ConsentList(p: { rows: ConsentRow[]; onToggle: (kind: ConsentKind) => void; onView: (kind: ConsentKind) => void }) {
  return (
    <ul className={x.consents} aria-label="동의">
      {p.rows.map((r) => (
        <li key={r.kind}>
          <label className={x.check}>
            <input type="checkbox" checked={r.checked} onChange={() => p.onToggle(r.kind)} />
            <span>
              {r.title} <small>({r.required ? '필수' : '선택'})</small>
            </span>
          </label>
          <button type="button" aria-label={`${r.title} 전문 보기`} onClick={() => p.onView(r.kind)}>
            보기
          </button>
        </li>
      ))}
    </ul>
  )
}

/** 생년월일, 성별, 동의를 받습니다. 모집하는 나이가 아니면 birthError 로 알리고 다음으로 가지 않습니다. */
export function SignUpInfoScreen(p: {
  /** 적은 숫자 그대로. 예: '19960412' */
  birthDigits: string
  birthError?: string | null
  gender: Gender | null
  consents: ConsentRow[]
  onBirth: (digits: string) => void
  onGender: (g: Gender) => void
  onToggle: (kind: ConsentKind) => void
  onView: (kind: ConsentKind) => void
  onNext: () => void
  onBack: () => void
}) {
  const ready = p.birthDigits.length === 8 && p.gender !== null && p.consents.every((c) => c.checked || !c.required)
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.info} onBack={p.onBack} />}
      footer={
        <Button onClick={p.onNext} disabled={!ready}>
          다음
        </Button>
      }
    >
      <Body gap={22}>
        <Title size={30}>{'생년월일과 성별을\n알려 주세요'}</Title>
        <Stack gap={10}>
          <UnderlineInput
            label="생년월일 여덟 자리"
            large
            inputMode="numeric"
            autoComplete="bday"
            placeholder="예: 19960412"
            value={p.birthDigits}
            error={p.birthError}
            onChange={(e) => p.onBirth(e.currentTarget.value.replace(/\D/g, '').slice(0, 8))}
          />
          <Fine>만 {RECRUIT_AGE_MIN}~{RECRUIT_AGE_MAX}세인지 확인한 뒤 출생 연도만 저장해요. 출생 연도는 후보에게 보여요.</Fine>
        </Stack>
        <Stack gap={10}>
          <div className={x.segments} role="group" aria-label="성별">
            {(['female', 'male'] as const).map((g) => (
              <button key={g} type="button" className={x.segment} aria-pressed={p.gender === g} onClick={() => p.onGender(g)}>
                {genderLabel(g)}
              </button>
            ))}
          </div>
          <Fine>가입한 뒤에는 바꿀 수 없어요.</Fine>
        </Stack>
        <ConsentList rows={p.consents} onToggle={p.onToggle} onView={p.onView} />
      </Body>
    </Screen>
  )
}

// ─── S02c 휴대폰 인증 ────────────────────────────────────

/** 번호를 받고(stage 'phone'), 문자로 받은 6자리 코드를 받습니다(stage 'code'). 가입과 로그인이 함께 씁니다. */
export function PhoneScreen(p: {
  /** login 이면 '이미 가입했어요'(S01)에서 온 로그인. 진행 막대가 없습니다. */
  mode: 'signup' | 'login'
  stage: 'phone' | 'code'
  phone: string
  code: string
  error?: string | null
  busy?: boolean
  /** 문자를 다시 받을 수 있을 때까지 남은 초. 0 이면 바로 */
  wait: number
  onPhone: (v: string) => void
  onCode: (v: string) => void
  onSend: () => void
  onVerify: () => void
  /** 가입하지 않은 번호로 로그인했을 때만: 가입하러 가기 */
  onJoin?: () => void
  tip?: Tip | null
  onBack: () => void
}) {
  const login = p.mode === 'login'
  const isCode = p.stage === 'code'
  return (
    <Screen
      top={login ? <TopBar onBack={p.onBack} /> : <OnboardingTop step={PROGRESS.phone} onBack={p.onBack} />}
      footer={
        isCode ? (
          <>
            <Button onClick={p.onVerify} disabled={p.busy || p.code.length !== 6}>
              확인
            </Button>
            <Button variant="text" onClick={p.onSend} disabled={p.busy || p.wait > 0}>
              {p.wait > 0 ? `${p.wait}초 뒤에 문자 다시 받기` : '문자 다시 받기'}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={p.onSend} disabled={p.busy || p.phone.trim() === ''}>
              {p.busy ? '문자를 보내고 있어요' : '인증 문자 받기'}
            </Button>
            {p.onJoin && (
              <Button variant="text" onClick={p.onJoin}>
                처음 왔어요, 가입할게요
              </Button>
            )}
          </>
        )
      }
    >
      <Body gap={28}>
        <Title>{isCode ? '문자로 받은\n여섯 자리를 넣어 주세요' : login ? '가입한 번호를\n알려 주세요' : '휴대폰 번호를\n알려 주세요'}</Title>
        <Stack gap={10}>
          {isCode ? (
            <UnderlineInput
              key="code"
              label="인증 코드"
              large
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={p.code}
              error={p.error}
              onChange={(e) => p.onCode(e.currentTarget.value)}
            />
          ) : (
            <UnderlineInput
              key="phone"
              label="휴대폰 번호"
              large
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="010-0000-0000"
              value={p.phone}
              error={p.error}
              onChange={(e) => p.onPhone(e.currentTarget.value)}
            />
          )}
          <Fine>
            {!isCode
              ? '문자를 보내려고 번호를 Google Firebase에 전달해요. 다른 참가자에게는 보이지 않아요.'
              : DEMO
                ? `데모라서 문자는 가지 않아요. ${DEMO_CODE}을 넣어 주세요.`
                : `${p.phone} 번호로 보냈어요. 받은 뒤 바로 넣어 주세요.`}
          </Fine>
        </Stack>
        <TipSlot tip={p.tip} />
      </Body>
    </Screen>
  )
}

// ─── 참가 신청 시작(시안 없음) ───────────────────────────

/** 이미 가입한 사람이 새 시즌에 신청할 때. 바뀐 동의서가 있으면 여기서 다시 받습니다. */
export function ConsentScreen(p: {
  seasonName: string
  /** 다시 동의할 문서. 없으면 빈 배열 */
  consents: ConsentRow[]
  busy?: boolean
  error?: string | null
  tip?: Tip | null
  onToggle: (kind: ConsentKind) => void
  onView: (kind: ConsentKind) => void
  onNext: () => void
  onBack: () => void
}) {
  return (
    <Screen
      top={<TopBar onBack={p.onBack} />}
      footer={
        <>
          {p.error && <Fine align="center">{p.error}</Fine>}
          <Button onClick={p.onNext} disabled={p.busy || p.consents.some((c) => c.required && !c.checked)}>
            참가 신청하기
          </Button>
        </>
      }
    >
      <Body gap={28}>
        <Stack gap={12}>
          <Title>{`${p.seasonName}\n참가 신청을 할게요`}</Title>
          <Lead>{p.consents.length > 0 ? '동의서가 바뀌었어요. 읽고 다시 동의해 주세요.' : '나이대부터 차례로 확인해요. 지난번에 쓴 것이 남아 있으면 그대로 보여 드려요.'}</Lead>
        </Stack>
        {p.consents.length > 0 && <ConsentList rows={p.consents} onToggle={p.onToggle} onView={p.onView} />}
        <TipSlot tip={p.tip} />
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
  tip?: Tip | null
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
      : `${p.youngest} – ${p.oldest}세`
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
            <span>{p.max}세</span>
          </div>
        </Stack>
        <Fine>서로의 나이대에 들어가야 후보가 돼요.</Fine>
        <TipSlot tip={p.tip} />
      </Body>
    </Screen>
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
  tip?: Tip | null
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
        <TipSlot tip={p.tip} />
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
 * 연락처와 회사 메일 받기. 상호 호감 쌍은 발표 때 바로 열리므로 참가 확정 전에 받아야 해서 S04b 뒤에 넣었습니다.
 * 시안에 없어서 새로 만든 화면입니다.
 */
export function ContactScreen(p: {
  kind: Contact['kind']
  value: string
  error?: string | null
  /** 회사 메일. 같은 회사 빼기와 단계 알림에 씁니다 */
  email: string
  emailError?: string | null
  onKind: (k: Contact['kind']) => void
  onValue: (v: string) => void
  onEmail: (v: string) => void
  onNext: () => void
  onBack: () => void
  onRules: () => void
}) {
  const current = CONTACT_KINDS.find((k) => k.kind === p.kind) ?? CONTACT_KINDS[0]!
  return (
    <Screen
      top={<OnboardingTop step={PROGRESS.contact} onBack={p.onBack} onRules={p.onRules} />}
      footer={
        <Button onClick={p.onNext} disabled={p.value.trim() === '' || p.email.trim() === ''}>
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
        <Stack gap={10} style={{ paddingTop: 12 }}>
          <UnderlineInput
            label="회사 메일"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="회사 메일 주소"
            value={p.email}
            error={p.emailError}
            onChange={(e) => p.onEmail(e.currentTarget.value)}
          />
          <Fine>지메일, 네이버 같은 개인 메일은 쓸 수 없어요. 같은 회사 사람을 후보에서 뺄 때 쓰고, 단계가 바뀔 때만 이 주소로 알려 드려요. 상대에게는 보이지 않아요.</Fine>
        </Stack>
      </Body>
    </Screen>
  )
}

// ─── S05 피하고 싶은 사람 ────────────────────────────────

export function ExcludeScreen(p: {
  /** 회사 메일의 도메인. 아직 메일을 적지 않았으면 null: 같은 회사를 묻는 대신 메일을 적게 안내합니다 */
  companyDomain: string | null
  excludeSameOrg: boolean
  phone: string
  error?: string | null
  /** 화면용으로 가린 번호. 예: '010-****-1234' */
  excluded: { id: number; masked: string }[]
  onExcludeSameOrg: (v: boolean) => void
  /** 메일을 적는 화면으로 */
  onAddEmail: () => void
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
        <Stack gap={12}>
          <SectionLabel>같은 회사 사람</SectionLabel>
          {p.companyDomain ? (
            <>
              <Lead>@{p.companyDomain} 메일을 적은 사람을 모두 뺄까요?</Lead>
              <div className={x.segments} role="group" aria-label="같은 회사 사람을 뺄까요?">
                <button type="button" className={x.segment} aria-pressed={p.excludeSameOrg} onClick={() => p.onExcludeSameOrg(true)}>
                  빼 주세요
                </button>
                <button type="button" className={x.segment} aria-pressed={!p.excludeSameOrg} onClick={() => p.onExcludeSameOrg(false)}>
                  괜찮아요
                </button>
              </div>
              <Fine>다른 메일을 적은 동료는 알 수 없어요. 꼭 피하고 싶은 사람은 아래에 번호로 추가해 주세요.</Fine>
            </>
          ) : (
            <>
              <Lead>회사 메일을 적으면 같은 회사 사람을 뺄 수 있어요.</Lead>
              <div className={x.segments}>
                <button type="button" className={x.segment} onClick={p.onAddEmail}>
                  회사 메일 적기
                </button>
              </div>
            </>
          )}
        </Stack>
        <div>
          <SectionLabel>전화번호로 빼기</SectionLabel>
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
            서로 적은 사람은 일반 후보보다 먼저 매칭해요. 나이·설문 조건은 적용하지 않지만 제외하거나 차단한 사람과는 연결되지 않아요.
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
          <label className={x.check}>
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
