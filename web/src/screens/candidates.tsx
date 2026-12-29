// 후보, 관심, 순위 화면(S08, S08b, S08c, S08d, S09, S10). 보여 주기만 하고, 값과 할 일은 props 로 받습니다.
import { appearanceLabel } from '../logic/appearance'
import type { CandidateDetail, CandidateSummary, PhotoRef } from './types'
import {
  Body,
  Button,
  FloatBack,
  FloatButton,
  FloatLabel,
  Fine,
  HashChips,
  HelpButton,
  HeroPhoto,
  Lead,
  ListRow,
  PhotoTile,
  Polaroid,
  Screen,
  SectionLabel,
  Sheet,
  Stack,
  TintBadge,
  Title,
  TopBar,
  bareButton,
  FooterPair,
} from '../ui'
import x from './screens.module.css'

const KOREAN_COUNT = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']
const countWord = (n: number) => (n >= 0 && n <= 8 ? `${KOREAN_COUNT[n]} 명` : `${n}명`)

/** 사진 자리 색 번호. 같은 사람은 어느 화면에서나 같은 색이 되도록 화면 순서를 씁니다. */
const toneOf = (c: Pick<CandidateSummary, 'display_order'>) => c.display_order - 1

// ─── S08 / S08d 후보 여덟 명 ─────────────────────────────

export function CandidatesScreen(p: {
  candidates: CandidateSummary[]
  /** 아래 작은 글. 예: '세 명을 봤어요 · 관심 마감 D-2' 또는 '순위 마감 D-2' */
  footerNote: string
  /** 예: '관심 보낼 사람 고르기' 또는 '순위 정하기' */
  actionLabel: string
  onAction: () => void
  onOpen: (userId: string) => void
  onBack: () => void
  onRules: () => void
}) {
  return (
    <Screen
      top={<TopBar onBack={p.onBack} right={<HelpButton onClick={p.onRules} />} />}
      footer={
        <>
          <Fine align="center">{p.footerNote}</Fine>
          <Button onClick={p.onAction}>{p.actionLabel}</Button>
        </>
      }
    >
      <Body top={4} x={16} gap={16}>
        <div style={{ padding: '0 8px' }}>
          <Title size={30}>{`이번 시즌의\n${countWord(p.candidates.length)}`}</Title>
        </div>
        <div className={x.grid2}>
          {p.candidates.map((c) => {
            const fromThem = c.interest_to_me === true
            const appearance = appearanceLabel(c)
            return (
              <PhotoTile
                key={c.user_id}
                name={c.display_name}
                subtitle={appearance}
                photo={c.cover_photo}
                tone={toneOf(c)}
                viewed={c.viewed}
                tag={fromThem ? <TintBadge>나에게 관심</TintBadge> : undefined}
                label={`${c.display_name} 프로필 보기, ${appearance}${fromThem ? ', 나에게 관심을 보냈어요' : ''}${c.viewed ? ', 봤어요' : ''}`}
                onClick={() => p.onOpen(c.user_id)}
              />
            )
          })}
        </div>
      </Body>
    </Screen>
  )
}

// ─── S08b 규칙(시트) ────────────────────────────────────

/** 규칙 시트의 문장. 숫자와 날짜가 정해지면 값만 바꿉니다. */
export function rulesText(interestEnds: string): string[] {
  return [
    '나에게 보이는 후보도 같은 기간에 내 프로필을 봐요.',
    '후보가 보이는 순서는 사람마다 무작위예요.',
    '내가 낸 순위는 상대에게 보이지 않아요.',
    '순위에 넣을 때 그분의 가장 괜찮은 사진도 한 장 골라요. 매칭에는 쓰지 않아요.',
    '시즌의 매칭이 모두 끝나면 가장 많이 고른 사진만 본인에게 알려요. 누가, 몇 명이 골랐는지는 알리지 않아요.',
    '서로 순위에 넣은 사람끼리만 매칭해요. 서로 1순위라면 반드시 짝이 돼요.',
    '서로 지금 짝보다 더 원하는 두 사람이 따로 남지 않는 조합 중, 전체 순위 합이 가장 작은 조합을 골라요.',
    '합이 같으면 각 쌍의 두 순위 중 큰 숫자를 더해 합이 작은 조합을 골라요. 그래도 같으면 추첨해요.',
    '나이대와 설문 조건은 서로 모두 맞아야 후보가 돼요. 궁합 점수는 매기지 않아요.',
    '결과는 모두에게 같은 시각에 발표해요.',
    '사진은 미리 검수하지 않아요. 어긋난 사진은 신고로 처리해요.',
    `관심은 후보 중 한 분에게만 보낼 수 있어요. ${interestEnds} 뒤에 그분에게만 보여요.`,
    '이 데모는 가상 참가자로 진행해요. 실제 개인정보는 입력하지 마세요.',
  ]
}

export function RulesSheet(p: { open: boolean; interestEnds: string; onClose: () => void; onMore: () => void }) {
  return (
    <Sheet open={p.open} title="이번 시즌 규칙" onClose={p.onClose}>
      <ol className={x.rules}>
        {rulesText(p.interestEnds).map((r, i) => (
          <li key={i}>
            <span className={x.ruleNo}>{String(i + 1).padStart(2, '0')}</span>
            <span>{r}</span>
          </li>
        ))}
      </ol>
      <div style={{ paddingTop: 16 }}>
        <ListRow label="매칭 방식과 근거 전체 보기" onClick={p.onMore} plain />
      </div>
    </Sheet>
  )
}

// ─── S08c 관심 보내기 ───────────────────────────────────

export function InterestScreen(p: {
  candidates: CandidateSummary[]
  selectedId: string | null
  /** 예: '12월 30일 (수) 오후 9시' */
  interestEnds: string
  busy?: boolean
  onSelect: (userId: string) => void
  onSend: () => void
  onSkip: () => void
  onBack: () => void
  onRules: () => void
}) {
  const chosen = p.candidates.find((c) => c.user_id === p.selectedId)
  return (
    <Screen
      top={<TopBar onBack={p.onBack} right={<HelpButton onClick={p.onRules} />} />}
      footer={
        <>
          <Fine align="center">{p.interestEnds}까지 바꿀 수 있어요</Fine>
          <Button onClick={p.onSend} disabled={!chosen || p.busy}>
            {chosen ? `${chosen.display_name} 님께 보내기` : '한 분을 골라 주세요'}
          </Button>
          <Button variant="text" onClick={p.onSkip}>
            이번엔 보내지 않을게요
          </Button>
        </>
      }
    >
      <Body top={4} gap={20}>
        <Stack gap={10}>
          <Title size={28}>{'한 분께만\n관심을 보낼 수 있어요'}</Title>
          <Lead>{`${p.interestEnds} 이후에 그분이 순위를 정할 때 보여요. 보내지 않아도 괜찮아요.`}</Lead>
        </Stack>
        <div className={x.grid4} role="radiogroup" aria-label="관심 보낼 사람">
          {p.candidates.map((c) => {
            const on = c.user_id === p.selectedId
            return (
              <button
                key={c.user_id}
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={c.display_name}
                className={bareButton}
                style={{ height: 120 }}
                onClick={() => p.onSelect(c.user_id)}
              >
                <Polaroid width={76} photoHeight={85} label={c.display_name} photo={c.cover_photo} tone={toneOf(c)} selected={on} style={{ marginTop: 6 }} />
              </button>
            )
          })}
        </div>
        <Fine align="center">서로가 매긴 순위는 끝까지 알 수 없어요.</Fine>
      </Body>
    </Screen>
  )
}

// ─── S09 후보 프로필 ────────────────────────────────────

export function CandidateScreen(p: {
  candidate: CandidateDetail
  /** 1부터 */
  index: number
  total: number
  photoIndex: number
  onPhoto: (i: number) => void
  onPrev: () => void
  onNext: () => void
  onBack: () => void
  onReport: () => void
}) {
  const c = p.candidate
  const photos = c.photos.length > 0 ? c.photos : [c.cover_photo]
  const photo = photos[p.photoIndex % photos.length]
  const meta = [String(c.birth_year), c.headline, `사진 ${(p.photoIndex % photos.length) + 1} / ${photos.length}`]
    .filter(Boolean)
    .join(' · ')
  return (
    <Screen
      top={
        <HeroPhoto
          photo={photo}
          tone={toneOf(c)}
          height={460}
          topLeft={<FloatBack onClick={p.onBack} />}
          topCenter={<FloatLabel>{`${p.index} / ${p.total}`}</FloatLabel>}
          topRight={<FloatButton onClick={p.onReport}>신고</FloatButton>}
          onTap={photos.length > 1 ? () => p.onPhoto((p.photoIndex + 1) % photos.length) : undefined}
          tapLabel="다음 사진"
        >
          <div className={x.heroName}>{c.display_name}</div>
          <div className={x.heroMeta}>{appearanceLabel(c)}</div>
          <div className={x.heroMeta}>{meta}</div>
        </HeroPhoto>
      }
      footer={
        <FooterPair>
          <Button variant="soft" size="md" onClick={p.onPrev} disabled={p.index <= 1}>
            이전
          </Button>
          <Button variant="ink" size="md" onClick={p.onNext}>
            {p.index >= p.total ? '목록으로' : '다음 사람'}
          </Button>
        </FooterPair>
      }
    >
      <Body top={22} gap={18}>
        <p className={x.intro}>{c.intro}</p>
        {c.common_answers.length > 0 && (
          <Stack gap={8}>
            <SectionLabel>나와 같은 답</SectionLabel>
            <HashChips tags={c.common_answers.map((a) => a.tag)} />
          </Stack>
        )}
      </Body>
    </Screen>
  )
}

// ─── S10 순위 정하기 ────────────────────────────────────

export interface RankPerson {
  userId: string
  name: string
  /** 고른 사진. 아직 고르지 않았으면 대표 사진 */
  photo: Pick<PhotoRef, 'url'> | null
  tone: number
  interestToMe: boolean
}

/**
 * 누른 순서대로 1위부터 자리에 꽂습니다. 꽂을 때 그 사람의 가장 괜찮은 사진을 한 장 고릅니다(PhotoPickSheet). 자리 수는 후보 수와 같습니다(1~3위로 줄이지 않음, 가설).
 * placed, pool 은 logic/ranking.ts 의 RankBoard 에서 꺼낸 순서 그대로 받습니다.
 */
export function RankScreen(p: {
  placed: RankPerson[]
  pool: RankPerson[]
  slots: number
  /** 예: '순위 마감 D-2 · 그 전엔 언제든 바꿀 수 있어요' */
  deadlineNote: string
  submitLabel: string
  busy?: boolean
  onPlace: (userId: string) => void
  /** 꽂은 카드를 누름. 사진을 바꾸거나 순위에서 뺍니다. */
  onEdit: (userId: string) => void
  onSubmit: () => void
  onBack: () => void
  onRules: () => void
}) {
  const empty = Math.max(0, p.slots - p.placed.length)
  return (
    <Screen
      top={<TopBar onBack={p.onBack} right={<HelpButton onClick={p.onRules} />} />}
      footer={
        <>
          <Fine align="center">{p.deadlineNote}</Fine>
          <Button onClick={p.onSubmit} disabled={p.busy}>
            {p.submitLabel}
          </Button>
        </>
      }
    >
      <Body top={4} gap={18}>
        <Title size={28}>{'만나고 싶은 순서대로\n눌러 주세요'}</Title>
        <ol className={x.grid4} aria-label="내 순위" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {p.placed.map((r, i) => (
            <li key={r.userId}>
              <button
                type="button"
                className={bareButton}
                style={{ width: '100%', height: 116 }}
                aria-label={`${i + 1}위 ${r.name}, 눌러서 사진을 바꾸거나 빼기`}
                onClick={() => p.onEdit(r.userId)}
              >
                <Polaroid width={76} photoHeight={85} label={r.name} photo={r.photo} tone={r.tone} rank={i + 1} style={{ marginTop: 4 }} />
              </button>
            </li>
          ))}
          {Array.from({ length: empty }, (_, i) => (
            <li key={`slot-${i}`} className={x.slot} aria-label={`${p.placed.length + i + 1}위 빈자리`}>
              {p.placed.length + i + 1}
            </li>
          ))}
        </ol>
        {p.pool.length > 0 && (
          <Stack gap={14}>
            <SectionLabel>아직 고르지 않은 사람</SectionLabel>
            <div className={x.pool}>
              {p.pool.map((r, i) => (
                <button
                  key={r.userId}
                  type="button"
                  className={bareButton}
                  aria-label={`${r.name}${r.interestToMe ? ', 나에게 관심을 보냈어요' : ''}, 눌러서 사진을 고르고 다음 순위에 꽂기`}
                  onClick={() => p.onPlace(r.userId)}
                >
                  <Polaroid
                    width={92}
                    photoHeight={97}
                    label={r.name}
                    photo={r.photo}
                    tone={r.tone}
                    rotate={[-4, 3, -2, 2, -3, 4, -1, 1][i % 8]}
                    tag={r.interestToMe ? <TintBadge>나에게 관심</TintBadge> : undefined}
                  />
                </button>
              ))}
            </div>
          </Stack>
        )}
        <Stack gap={2}>
          <Fine align="center">꽂지 않은 사람과는 매칭되지 않아요.</Fine>
          {p.placed.length > 0 && <Fine align="center">꽂은 카드를 누르면 사진을 바꾸거나 뺄 수 있어요.</Fine>}
        </Stack>
      </Body>
    </Screen>
  )
}

/** 순위에 넣을 사람의 가장 괜찮은 사진 한 장 고르기(시트). 사진을 누르면 바로 정해집니다. */
export function PhotoPickSheet(p: {
  open: boolean
  name: string
  photos: PhotoRef[]
  tone: number
  selectedId: string | null
  onPick: (photoId: string) => void
  /** 이미 순위에 꽂은 사람이면 빼기 */
  onRemove?: () => void
  onClose: () => void
}) {
  return (
    <Sheet open={p.open} title={`${p.name} 님의 가장 괜찮은 사진은?`} onClose={p.onClose}>
      <Stack gap={18}>
        <div className={x.pickGrid} role="group" aria-label="사진">
          {p.photos.map((photo, i) => (
            <button
              key={photo.id}
              type="button"
              className={bareButton}
              aria-label={`${i + 1}번째 사진 고르기`}
              aria-pressed={photo.id === p.selectedId}
              onClick={() => p.onPick(photo.id)}
            >
              <Polaroid width={104} photoHeight={128} photo={photo} tone={p.tone} selected={photo.id === p.selectedId} />
            </button>
          ))}
        </div>
        <Fine align="center">{`${p.name} 님에게는 시즌이 끝난 뒤 가장 많이 고른 사진만 알려요. 누가 골랐는지는 알리지 않아요.`}</Fine>
        {p.onRemove && (
          <Button variant="text" onClick={p.onRemove}>
            순위에서 빼기
          </Button>
        )}
      </Stack>
    </Sheet>
  )
}
