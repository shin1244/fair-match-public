// 홈과 하단 탭 화면(S06, S06b, S07, S15). 보여 주기만 하고, 값과 할 일은 props 로 받습니다.
import type { HomeState, PhotoRef } from './types'
import { SourceLink } from './SourceLink'
import {
  Avatar,
  Body,
  Button,
  Eyebrow,
  Fine,
  HeadRow,
  HelpButton,
  InkBadge,
  Lead,
  ListRow,
  PolaroidStack,
  Screen,
  Sheet,
  Stack,
  TabBar,
  Timeline,
  Title,
  type Tab,
  type TimelineItem,
} from '../ui'
import x from './screens.module.css'

const KOREAN_COUNT = ['영', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟']
const countWord = (n: number) => (n >= 0 && n <= 8 ? `${KOREAN_COUNT[n]} 명` : `${n}명`)

/** 홈 카드에 넣을 날짜 글(한국 시간으로 적은 것). 컨테이너가 time.ts 로 만들어 넘깁니다. */
export interface HomeDates {
  /** 예: 'D-2'. 마감이 없는 상태면 null */
  dday: string | null
  /** 예: '12월 27일 (일) 오후 9시' */
  recruitEnds: string
  interestEnds: string
  rankEnds: string
  announce: string
}

interface CardCopy {
  badge?: string
  title: string
  lead: string
  action?: string
  /** 분홍이 아니라 회색 카드(기다리는 상태) */
  quiet?: boolean
}

/**
 * 홈 상태별 문구. 화면에 보일 말만 고릅니다(어느 상태인지는 logic/home.ts 의 homeState 가 정함).
 * 시안에는 browse 하나만 있고, 나머지 문구는 같은 톤으로 새로 쓴 것입니다.
 */
export function homeCopy(state: HomeState, d: HomeDates): CardCopy {
  switch (state.kind) {
    case 'join':
      return { title: '한 시즌,\n한 사람.', lead: `${d.recruitEnds}까지 참가 신청을 받아요.`, action: '참가 신청하기' }
    case 'onboarding':
      return {
        badge: d.dday ? `모집 마감 ${d.dday}` : undefined,
        title: '참가 신청을\n이어서 해 주세요',
        lead: `${d.recruitEnds}까지 마쳐야 이번 시즌에 참가해요.`,
        action: '이어서 하기',
      }
    case 'recruiting':
      return {
        badge: d.dday ? `모집 마감 ${d.dday}` : undefined,
        title: '참가 신청을\n마쳤어요',
        lead: `모집이 끝나면 후보를 보여 드려요. 그 전엔 할 일이 없어요.`,
        action: state.canInvite ? '친구 초대하기' : undefined,
      }
    case 'preparing':
      return state.after === 'recruit'
        ? { title: '모집이\n끝났어요', lead: '후보를 준비하고 있어요. 준비되면 메일로 알려 드려요.', quiet: true }
        : { title: '관심을\n모으고 있어요', lead: '곧 받은 관심이 공개되고 순위를 정할 수 있어요.', quiet: true }
    case 'browse':
      return {
        badge: d.dday ? `관심 마감 ${d.dday}` : undefined,
        title: `후보 ${countWord(state.candidates)}의\n프로필이 도착했어요`,
        lead: `${d.interestEnds}까지 둘러보고, 한 분께 관심을 보낼 수 있어요`,
        action: '보러 가기',
      }
    case 'rank':
      return state.submitted
        ? {
            badge: d.dday ? `순위 마감 ${d.dday}` : undefined,
            title: '순위를\n냈어요',
            lead: `${d.rankEnds}까지 언제든 바꿀 수 있어요.`,
            action: '순위 보기',
          }
        : {
            badge: d.dday ? `순위 마감 ${d.dday}` : undefined,
            title: '만나고 싶은 순서를\n정해 주세요',
            lead: `${d.rankEnds}까지예요. 꽂지 않은 사람과는 매칭되지 않아요.`,
            action: '순위 정하기',
          }
    case 'waiting_announce':
      return { title: '발표를\n기다려 주세요', lead: `${d.announce}에 모두에게 같은 시각에 알려 드려요.`, quiet: true }
    case 'result':
      return { title: '결과가\n나왔어요', lead: '모두에게 같은 시각에 발표했어요.', action: '결과 보기' }
    case 'missed':
      return { title: '이번 시즌 모집이\n끝났어요', lead: '다음 시즌에 만나요.', quiet: true }
    case 'out':
      return state.reason === 'waitlisted'
        ? { title: '이번 시즌은\n자리가 모자랐어요', lead: '성비를 맞추는 추첨에서 빠졌어요. 다음 시즌에 먼저 자리를 드려요.', quiet: true }
        : state.reason === 'cancelled'
          ? { title: '참가를\n취소했어요', lead: '다음 시즌에 다시 신청할 수 있어요.', quiet: true }
          : { title: '이번 시즌 매칭에서\n빠졌어요', lead: '신고 처리 결과예요.', quiet: true }
    case 'season_closed':
      return { title: '이번 시즌이\n끝났어요', lead: '함께해 주셔서 고마워요.', quiet: true }
  }
}

// ─── S06 홈 ─────────────────────────────────────────────

export function HomeScreen(p: {
  seasonName: string
  userName: string
  state: HomeState
  dates: HomeDates
  /** 오른쪽 아래 일정 줄의 값. 예: '발표 1월 3일 (일)' */
  scheduleNote: string
  /** 참가자 초대를 연 시즌인지(초대 탭) */
  invitesOpen: boolean
  onAction: () => void
  onSchedule: () => void
  onTab: (t: Tab) => void
}) {
  const c = homeCopy(p.state, p.dates)
  return (
    <Screen tabs={<TabBar active="home" invites={p.invitesOpen} onSelect={p.onTab} />}>
      <Body top={8} x={16} gap={12} bottom={8}>
        <HeadRow left={<Eyebrow>{p.seasonName}</Eyebrow>} right={<span style={{ fontSize: 14, color: 'var(--color-text-sub)' }}>{p.userName} 님</span>} style={{ padding: '0 8px' }} />
        <section className={`${x.homeCard} ${c.quiet ? x.quiet : ''}`} aria-live="polite">
          <div style={{ display: 'flex', minHeight: 30 }}>{c.badge && <InkBadge>{c.badge}</InkBadge>}</div>
          <PolaroidStack
            height={250}
            width={310}
            cards={[
              { left: 14, top: 52, width: 118, photoHeight: 141, rotate: -9, tone: 3 },
              { left: 178, top: 58, width: 118, photoHeight: 141, rotate: 10, tone: 4 },
              { left: 82, top: 26, width: 146, photoHeight: 177, rotate: 1, tone: 1 },
            ]}
          />
          <Stack gap={20}>
            <Stack gap={8}>
              <Title size={30}>{c.title}</Title>
              <p style={{ fontSize: 15, color: 'var(--color-text-sub-on-tint)', wordBreak: 'keep-all' }}>
                {c.lead}
              </p>
            </Stack>
            {c.action && <Button onClick={p.onAction}>{c.action}</Button>}
          </Stack>
        </section>
        <div style={{ padding: '0 8px' }}>
          <ListRow label="시즌 일정" value={p.scheduleNote} onClick={p.onSchedule} plain />
        </div>
      </Body>
    </Screen>
  )
}

// ─── S06b 시즌 일정(시트) ───────────────────────────────

export function ScheduleSheet(p: {
  open: boolean
  title: string
  items: TimelineItem[]
  /** 예: '참가자 120명 · 여 58 · 남 62 · 예상 매칭 확률 71%' */
  statsNote: string
  onClose: () => void
}) {
  return (
    <Sheet open={p.open} title={p.title} onClose={p.onClose}>
      <Timeline items={p.items} />
      <div style={{ borderTop: '1px solid var(--color-line)', paddingTop: 14, fontSize: 14, color: 'var(--color-text-sub)' }}>{p.statsNote}</div>
    </Sheet>
  )
}

// ─── S07 초대 ───────────────────────────────────────────

export interface InviteTicket {
  /** '여성' 또는 '남성' */
  genderLabel: string
  remaining: number
}

export function InviteScreen(p: {
  seasonName: string
  /** 예: '지금은 여성 참가자가 부족해요.' 균형이면 null */
  shortageNote: string | null
  main: InviteTicket
  other: InviteTicket
  invitedCount: number
  onCopy: (which: 'main' | 'other') => void
  onOther: () => void
  onInvited: () => void
  onRules: () => void
  onTab: (t: Tab) => void
}) {
  return (
    <Screen tabs={<TabBar active="invite" invites onSelect={p.onTab} />}>
      <Body top={8} gap={24}>
        <HeadRow left={<Eyebrow>INVITATION</Eyebrow>} right={<HelpButton onClick={p.onRules} />} style={{ marginRight: -10 }} />
        <Stack gap={12}>
          <Title>{'친구에게\n초대장을 보내요'}</Title>
          {p.shortageNote && <Lead>{p.shortageNote}</Lead>}
        </Stack>
        <section className={x.ticket} aria-label={`${p.main.genderLabel} 친구 초대장`}>
          <div className={x.ticketTop}>
            <Eyebrow color="var(--color-accent-text)">{p.seasonName} · 초대장</Eyebrow>
            <div className={x.ticketName}>{p.main.genderLabel} 친구 초대</div>
            <div className={x.ticketNote}>IT 업계나 이공계가 아니어도 참가할 수 있어요.</div>
          </div>
          <div className={x.ticketBottom}>
            <span>남은 초대장 {p.main.remaining}장</span>
            <button type="button" className={x.copyButton} onClick={() => p.onCopy('main')} disabled={p.main.remaining === 0}>
              링크 복사
            </button>
          </div>
        </section>
        <div>
          <ListRow label={`${p.other.genderLabel} 친구 초대`} value={`${p.other.remaining}장 남음`} onClick={p.onOther} />
          <ListRow label="내가 초대한 사람" value={`${p.invitedCount}명`} onClick={p.onInvited} plain />
        </div>
      </Body>
    </Screen>
  )
}

// ─── S15 내 정보와 데이터 ────────────────────────────────

export type MeItem = 'profile' | 'survey' | 'exclusions' | 'notify' | 'rules' | 'reports' | 'data'

export function MeScreen(p: {
  name: string
  /** 예: '본인 인증 · 회사 인증 완료' */
  verifiedNote: string
  photo: Pick<PhotoRef, 'url'> | null
  notifyLabel: string
  dataNote: string
  /** 참가자 초대를 연 시즌인지(초대 탭) */
  invitesOpen: boolean
  onItem: (item: MeItem) => void
  /** 참가 중이 아니면 없음(참가 취소 줄을 숨김) */
  onCancelEntry?: () => void
  onDeleteAccount: () => void
  onLogout?: () => void
  onTab: (t: Tab) => void
}) {
  const rows: { id: MeItem; label: string; value?: string }[] = [
    { id: 'profile', label: '프로필과 사진' },
    { id: 'survey', label: '조건 설문 답' },
    { id: 'exclusions', label: '만나지 않을 사람' },
    { id: 'notify', label: '알림', value: p.notifyLabel },
    { id: 'rules', label: '매칭 규칙과 근거' },
    { id: 'reports', label: '신고 내역' },
    { id: 'data', label: '내 데이터', value: p.dataNote },
  ]
  return (
    <Screen tabs={<TabBar active="me" invites={p.invitesOpen} onSelect={p.onTab} />}>
      <Body top={28} gap={20}>
        <div className={x.meHead}>
          <Avatar photo={p.photo} tone={4} />
          <Stack gap={2}>
            <div className={x.meName}>{p.name}</div>
            <Fine>{p.verifiedNote}</Fine>
          </Stack>
        </div>
        <div>
          {rows.map((r) => (
            <ListRow key={r.id} label={r.label} value={r.value} onClick={() => p.onItem(r.id)} />
          ))}
        </div>
        <div className={x.programLinks}>
          <SourceLink />
          <a href="/docs/LICENSE.txt" download="LICENSE.txt">AGPLv3 원문</a>
          <a href="/docs/NOTICE.txt" download="NOTICE.txt">저작권 고지</a>
        </div>
        <div className={x.underlineLinks}>
          {p.onLogout && (
            <button type="button" onClick={p.onLogout}>
              로그아웃
            </button>
          )}
          {p.onCancelEntry && (
            <button type="button" onClick={p.onCancelEntry}>
              시즌 참가 취소
            </button>
          )}
          <button type="button" onClick={p.onDeleteAccount}>
            탈퇴하고 데이터 삭제
          </button>
        </div>
      </Body>
    </Screen>
  )
}

// ─── 목록 시트(시안 없음): 내가 초대한 사람, 신고 내역 ─────────────

export interface ListSheetItem {
  id: string
  title: string
  sub: string
  /** 오른쪽 작은 단추. 예: '거두기' */
  action?: { label: string; onClick: () => void }
}

/** 한 줄 목록을 보여 주는 시트. 비어 있으면 empty 글을 보여 줍니다. */
export function ListSheet(p: { open: boolean; title: string; items: ListSheetItem[]; empty: string; busy?: boolean; error?: string | null; onClose: () => void }) {
  return (
    <Sheet open={p.open} title={p.title} onClose={p.onClose}>
      {p.items.length === 0 ? (
        <Fine>{p.empty}</Fine>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {p.items.map((it) => (
            <li key={it.id} className={x.listItem}>
              <span>
                <span className={x.listTitle}>{it.title}</span>
                <span className={x.listSub}>{it.sub}</span>
              </span>
              {it.action && (
                <button type="button" className={x.removeButton} disabled={p.busy} onClick={it.action.onClick}>
                  {it.action.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {p.error && <Fine>{p.error}</Fine>}
    </Sheet>
  )
}
