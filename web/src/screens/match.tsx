// 발표 뒤 화면(S11, S12, S12b, S13, S14, S16, S17). 보여 주기만 하고, 값과 할 일은 props 로 받습니다.
import type { PhotoRef, ReportReason } from '../api/types'
import type { Tip } from '../logic/tips'
import {
  Body,
  Button,
  Eyebrow,
  Fine,
  FloatBack,
  FloatButton,
  FooterPair,
  HashChips,
  HelpButton,
  HeroPhoto,
  Lead,
  Polaroid,
  PolaroidStack,
  RadioRow,
  Screen,
  SectionLabel,
  Sheet,
  Stack,
  TextAction,
  TextArea,
  TipSlot,
  Title,
  ToggleRow,
  TopBar,
} from '../ui'
import x from './screens.module.css'

type Pic = Pick<PhotoRef, 'url'> | null

const SAFETY = '첫 만남은 사람이 많은 곳에서. 약속 시간과 장소는 가까운 사람에게 알려 두세요.'

// ─── S11 매칭 결과 ──────────────────────────────────────

export function ResultScreen(p: {
  seasonName: string
  partnerName: string
  partnerAppearance: string
  partnerPhoto: Pic
  partnerTone: number
  tags: string[]
  /** 예: '1월 5일 (화) 오후 8시' */
  acceptEnds: string
  /** 이미 수락했으면 true(상대 응답은 보여 주지 않음) */
  accepted: boolean
  busy?: boolean
  onAccept: () => void
  onDecline: () => void
  onProfile: () => void
  onBack: () => void
  onReport: () => void
}) {
  return (
    <Screen
      top={
        <HeroPhoto
          photo={p.partnerPhoto}
          tone={p.partnerTone}
          height={540}
          radius={36}
          topLeft={<FloatBack onClick={p.onBack} />}
          topRight={<FloatButton onClick={p.onReport}>신고</FloatButton>}
        >
          <Eyebrow color="#FFFFFF">{p.seasonName} · MATCH</Eyebrow>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
            <Title size={36} color="#FFFFFF">{`${p.partnerName} 님과\n이어졌어요`}</Title>
            <span style={{ pointerEvents: 'auto' }}>
              <FloatButton onClick={p.onProfile}>프로필</FloatButton>
            </span>
          </div>
          <div className={x.heroMeta}>{p.partnerAppearance}</div>
        </HeroPhoto>
      }
      footer={
        p.accepted ? (
          <Button variant="soft" disabled>
            수락했어요
          </Button>
        ) : (
          <FooterPair>
            <Button variant="soft" onClick={p.onDecline} disabled={p.busy}>
              거절
            </Button>
            <Button onClick={p.onAccept} disabled={p.busy}>
              수락
            </Button>
          </FooterPair>
        )
      }
    >
      <Body top={20} gap={14}>
        <HashChips tags={p.tags} />
        <Fine>
          {p.accepted
            ? `${p.acceptEnds}까지 기다려 주세요. 둘 다 수락하면 연락처가 열려요.`
            : `둘 다 수락하면 연락처가 열려요. ${p.acceptEnds}까지 답해 주세요.`}
        </Fine>
      </Body>
    </Screen>
  )
}

// ─── S12 / S12b 연락처 공개 ─────────────────────────────

export function ContactRevealScreen(p: {
  /** 상호 호감 쌍이면 true(S12b) */
  mutual: boolean
  partnerName: string
  partnerAppearance: string
  myPhoto: Pic
  partnerPhoto: Pic
  contactText: string
  tags: string[]
  copied?: boolean
  /** 만난 뒤 피드백 설문으로. 아직 열리지 않았으면 없음 */
  onFeedback?: () => void
  onCopy: () => void
  onHome: () => void
  onBack: () => void
  onReport: () => void
}) {
  return (
    <Screen
      top={<TopBar onBack={p.onBack} right={<TextAction onClick={p.onReport}>신고</TextAction>} />}
      footer={
        <>
          {p.onFeedback && (
            <Button variant="text" onClick={p.onFeedback}>
              만나 본 이야기 들려주기
            </Button>
          )}
          <Button variant="soft" onClick={p.onHome}>
            홈으로
          </Button>
        </>
      }
    >
      <Body top={4} gap={22}>
        <PolaroidStack
          height={168}
          cards={[
            { left: 72, top: 14, width: 108, photoHeight: 129, rotate: -7, tone: 4, photo: p.myPhoto },
            { left: 164, top: 10, width: 108, photoHeight: 129, rotate: 6, tone: 0, photo: p.partnerPhoto },
          ]}
        />
        <Stack gap={6} style={{ alignItems: 'center', textAlign: 'center' }}>
          {p.mutual && <Eyebrow color="var(--color-accent-text)">SECRET · MATCH</Eyebrow>}
          <Title size={30} align="center">
            {p.mutual ? '서로 만나고\n싶었던 사이예요' : '서로 수락했어요'}
          </Title>
          <Lead align="center">{p.partnerName} 님 · {p.partnerAppearance}</Lead>
          {p.mutual && <Fine align="center">두 분 다 서로를 적어서 수락 없이 바로 열렸어요</Fine>}
        </Stack>
        <Stack gap={14}>
          <div className={x.contactValue}>{p.contactText}</div>
          <Button onClick={p.onCopy}>{p.copied ? '복사했어요' : '연락처 복사'}</Button>
          <Fine align="center">2주 안에 만날 날을 잡아 보세요.</Fine>
        </Stack>
        <Stack gap={8}>
          <SectionLabel>첫 대화 거리</SectionLabel>
          <HashChips tags={p.tags} />
        </Stack>
        <Fine>{SAFETY}</Fine>
      </Body>
    </Screen>
  )
}

// ─── S13 재매칭과 미매칭 ────────────────────────────────

export function RematchScreen(p: {
  /** not_connected: 이어지지 않음, unmatched: 이번 시즌 짝 없음 */
  kind: 'not_connected' | 'unmatched'
  /** 재매칭 대상이면 일정. 예: { date: '1월 6일 (수) 오후 8시', optedIn: true } */
  rematch: { date: string; optedIn: boolean } | null
  onOptIn: (on: boolean) => void
  onHome: () => void
  onBack: () => void
  onRules: () => void
}) {
  const unmatched = p.kind === 'unmatched'
  return (
    <Screen
      top={<TopBar onBack={p.onBack} right={<HelpButton onClick={p.onRules} />} />}
      footer={
        <Button variant="soft" onClick={p.onHome}>
          홈으로
        </Button>
      }
    >
      <Body top={28} gap={28}>
        <Stack gap={12}>
          <Title>{unmatched ? '이번 시즌엔\n짝을 찾지 못했어요' : '이번엔\n이어지지 않았어요'}</Title>
          <Lead>{unmatched ? '다음 시즌이 열리면 다시 신청할 수 있어요.' : '누가 거절했는지는 서로 알 수 없어요.'}</Lead>
        </Stack>
        {p.rematch && (
          <div style={{ borderTop: '1px solid var(--color-line)' }}>
            <Stack gap={4} style={{ padding: '20px 0 16px' }}>
              <div style={{ fontSize: 19, fontWeight: 700 }}>{p.rematch.date}에 한 번 더 매칭해요</div>
              <div style={{ fontSize: 14, color: 'var(--color-text-sub)' }}>처음 낸 순위 그대로예요. 따로 할 일은 없어요.</div>
            </Stack>
            <div style={{ borderTop: '1px solid var(--color-line)' }}>
              <ToggleRow label="재매칭에 참여" checked={p.rematch.optedIn} onChange={p.onOptIn} plain />
            </div>
          </div>
        )}
      </Body>
    </Screen>
  )
}

// ─── S14 신고(시트) ─────────────────────────────────────

const REASONS: { id: ReportReason; label: string }[] = [
  { id: 'photo', label: '얼굴이 없거나 본인이 아닌 사진' },
  { id: 'fake_profile', label: '사실과 다른 프로필' },
  { id: 'abusive', label: '불쾌하거나 위협적인 언행' },
  { id: 'no_show', label: '약속에 나오지 않음' },
  { id: 'other', label: '그 밖의 문제' },
]

export function ReportSheet(p: {
  open: boolean
  targetName: string
  reason: ReportReason | null
  detail: string
  block: boolean
  busy?: boolean
  error?: string | null
  onReason: (r: ReportReason) => void
  onDetail: (v: string) => void
  onBlock: (v: boolean) => void
  onSubmit: () => void
  onClose: () => void
}) {
  return (
    <Sheet open={p.open} title="신고하기" onClose={p.onClose}>
      <Stack gap={12}>
        <Fine>{p.targetName} 님을 신고해요. 상대에게는 알리지 않아요.</Fine>
        <div role="radiogroup" aria-label="신고 이유">
          {REASONS.map((r) => (
            <RadioRow key={r.id} name="report-reason" checked={p.reason === r.id} label={r.label} onSelect={() => p.onReason(r.id)} />
          ))}
        </div>
        <TextArea label="자세한 내용" short placeholder="언제 어떤 일이 있었는지 (선택)" value={p.detail} onChange={(e) => p.onDetail(e.currentTarget.value)} />
        <ToggleRow label="이 사람과 다시 만나지 않기" checked={p.block} onChange={p.onBlock} plain />
        <Fine align="center">위급한 상황이면 먼저 112에 신고해 주세요.</Fine>
        {p.error && <Fine align="center">{p.error}</Fine>}
        <Button variant="ink" onClick={p.onSubmit} disabled={p.reason === null || p.busy}>
          신고 제출
        </Button>
      </Stack>
    </Sheet>
  )
}

// ─── S16 피드백 설문 ────────────────────────────────────

/**
 * 피드백 한 문항. 고르는 문항은 누르면 바로 다음으로 넘어가고,
 * 글로 쓰는 문항(kind 'text', 시안에 없음)은 아래 단추로 보냅니다.
 */
export function FeedbackScreen(p: {
  index: number
  total: number
  prompt: string
  kind?: 'choice' | 'text'
  options: { value: number; label: string }[]
  selected: number | null
  text?: string
  busy?: boolean
  error?: string | null
  onSelect: (value: number) => void
  onText?: (v: string) => void
  onNext?: () => void
  onBack: () => void
}) {
  const isText = p.kind === 'text'
  return (
    <Screen
      top={
        <>
          <TopBar onBack={p.onBack} title={`${p.index} / ${p.total}`} />
          <div style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0,1fr)', gap: 4, padding: '0 24px' }} aria-hidden="true">
            {Array.from({ length: p.total }, (_, i) => (
              <span key={i} style={{ height: 3, borderRadius: 2, background: i < p.index ? 'var(--color-text)' : 'var(--color-line)' }} />
            ))}
          </div>
        </>
      }
      footer={
        <>
          {p.error && <Fine align="center">{p.error}</Fine>}
          {isText && p.onNext && (
            <Button onClick={p.onNext} disabled={p.busy}>
              {(p.text ?? '').trim() ? '보내기' : '건너뛰기'}
            </Button>
          )}
          <Fine align="center">답은 상대에게 보이지 않아요.</Fine>
        </>
      }
    >
      <Body gap={28}>
        <Title>{p.prompt}</Title>
        {isText ? (
          <TextArea label="하고 싶은 말" placeholder="자유롭게 적어 주세요 (선택)" value={p.text ?? ''} onChange={(e) => p.onText?.(e.currentTarget.value)} />
        ) : (
          <Stack gap={10}>
            {p.options.map((o) => (
              <button key={o.value} type="button" className={x.answer} aria-pressed={p.selected === o.value} disabled={p.busy} onClick={() => p.onSelect(o.value)}>
                {o.label}
              </button>
            ))}
          </Stack>
        )}
      </Body>
    </Screen>
  )
}

// ─── S17 가장 많이 고른 내 사진 ─────────────────────────

/** 시즌의 매칭이 모두 끝난 뒤. 표 수는 나를 순위에 넣은 사람 수를 짐작하게 하므로 보여 주지 않습니다. */
export function PhotoResultScreen(p: {
  /** 똑같이 많으면 여러 장. 한 사진에 두 표 이상 모이지 않았으면 비어 있음 */
  photos: PhotoRef[]
  /** 예: '2월 3일 (수)' */
  until: string
  tip?: Tip | null
  onHome: () => void
  onBack: () => void
}) {
  const n = p.photos.length
  const [width, photoHeight] = n === 1 ? [208, 260] : n === 2 ? [148, 184] : [104, 128]
  return (
    <Screen
      top={<TopBar onBack={p.onBack} />}
      footer={
        <Button variant="soft" onClick={p.onHome}>
          홈으로
        </Button>
      }
    >
      <Body top={16} gap={28}>
        <Stack gap={12}>
          <Title>{n > 0 ? '가장 많이 고른\n내 사진이에요' : '이번엔 표가\n한 사진에 모이지 않았어요'}</Title>
          <Lead>{n > 1 ? '나를 순위에 넣은 분들이 똑같이 많이 골랐어요.' : n === 1 ? '나를 순위에 넣은 분들이 골랐어요.' : '두 분 이상이 같은 사진을 골랐을 때만 알려 드려요.'}</Lead>
        </Stack>
        {n > 0 && (
          <div className={x.pickGrid}>
            {p.photos.map((photo, i) => (
              <Polaroid key={photo.id} width={width} photoHeight={photoHeight} photo={photo} tone={i} />
            ))}
          </div>
        )}
        {n > 0 && <Fine align="center">{`누가, 몇 명이 골랐는지는 알려 드리지 않아요. ${p.until} 전까지 볼 수 있어요.`}</Fine>}
        <TipSlot tip={p.tip} />
      </Body>
    </Screen>
  )
}
