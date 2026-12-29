// 공용 부품. 화면은 이 부품을 조합해 만들고, 판단(로직)은 갖지 않습니다.
// 누르면 할 일은 모두 props 의 콜백으로 받습니다.
import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react'
import type { PhotoRef } from '../api/types'
import {
  BackIcon,
  CheckIcon,
  ChevronIcon,
  CloseIcon,
  HelpIcon,
  HomeIcon,
  PersonIcon,
  SendIcon,
  Silhouette,
} from './icons'
import s from './ui.module.css'

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

// ─── 화면 틀 ─────────────────────────────────────────────

export function Screen({
  tone = 'light',
  top,
  footer,
  tabs,
  children,
}: {
  tone?: 'light' | 'dark'
  /** 스크롤되지 않는 위쪽(상단바, 진행 막대, 큰 사진) */
  top?: ReactNode
  /** 아래에 붙는 버튼 자리 */
  footer?: ReactNode
  /** 하단 탭 */
  tabs?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className={cx(s.frame, tone === 'dark' && s.dark)}>
      {top}
      {children}
      {footer && <div className={s.footer}>{footer}</div>}
      {tabs}
    </div>
  )
}

/** 본문. 간격은 시안 숫자(px)로 받습니다. */
export function Body({
  gap = 24,
  top = 36,
  x = 24,
  bottom = 0,
  children,
}: {
  gap?: number
  top?: number
  x?: number
  bottom?: number
  children?: ReactNode
}) {
  const style = { '--gap': `${gap}px`, '--top': `${top}px`, '--x': `${x}px`, '--bottom': `${bottom}px` } as CSSProperties
  return (
    <main className={s.body} style={style}>
      {children}
    </main>
  )
}

/** 세로로 쌓기(간격만 주는 묶음) */
export function Stack({ gap = 12, children, style }: { gap?: number; children?: ReactNode; style?: CSSProperties }) {
  return <div style={{ display: 'flex', flexDirection: 'column', gap, ...style }}>{children}</div>
}

export function FooterPair({ children }: { children: ReactNode }) {
  return <div className={s.footerPair}>{children}</div>
}

// ─── 상단바 ─────────────────────────────────────────────

export function TopBar({ onBack, title, right }: { onBack?: () => void; title?: string; right?: ReactNode }) {
  return (
    <div className={s.topBar}>
      {onBack ? (
        <button type="button" className={s.iconButton} aria-label="뒤로" onClick={onBack}>
          <BackIcon />
        </button>
      ) : (
        <span className={s.spacer} />
      )}
      <span className={s.topTitle}>{title}</span>
      {right ?? <span className={s.spacer} />}
    </div>
  )
}

export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={s.iconButton} aria-label="규칙 보기" onClick={onClick}>
      <HelpIcon />
    </button>
  )
}

export function TextAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className={s.textAction} onClick={onClick}>
      {children}
    </button>
  )
}

/** 온보딩 진행 막대. step 칸까지 채웁니다. */
export function Progress({ step, total }: { step: number; total: number }) {
  return (
    <div className={s.progress} role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={step} aria-label="참가 신청 진행">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < step ? s.on : undefined} />
      ))}
    </div>
  )
}

/** 상단바 없이 영문 머리글과 오른쪽 거리가 있는 줄(시작, 홈, 초대) */
export function HeadRow({ left, right, style }: { left?: ReactNode; right?: ReactNode; style?: CSSProperties }) {
  return (
    <div className={s.headRow} style={style}>
      {left}
      {right}
    </div>
  )
}

// ─── 글자 ───────────────────────────────────────────────

/** 큰 명조 제목. 줄바꿈은 문자열의 \n 으로 */
export function Title({
  children,
  size = 32,
  as: As = 'h1',
  align,
  color,
}: {
  children: ReactNode
  size?: number
  as?: 'h1' | 'h2' | 'div'
  align?: 'center'
  color?: string
}) {
  return (
    <As className={s.title} style={{ fontSize: size, textAlign: align, color }}>
      {children}
    </As>
  )
}

export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className={s.eyebrow} style={{ color }}>
      {children}
    </span>
  )
}

export function Lead({ children, align, color }: { children: ReactNode; align?: 'center'; color?: string }) {
  return (
    <p className={s.lead} style={{ textAlign: align, color }}>
      {children}
    </p>
  )
}

export function Fine({ children, align }: { children: ReactNode; align?: 'center' }) {
  return (
    <div className={s.fine} style={{ textAlign: align }}>
      {children}
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className={s.label}>{children}</div>
}

// ─── 버튼 ───────────────────────────────────────────────

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ink' | 'soft' | 'white' | 'text'
  size?: 'lg' | 'md' | 'small'
}

/** 로즈(primary)는 화면마다 누를 것 하나에만 씁니다. */
export function Button({ variant = 'primary', size = 'lg', className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        s.button,
        variant === 'text' ? s.textButton : s[variant],
        size === 'md' && s.md,
        size === 'small' && s.small,
        className,
      )}
      {...rest}
    />
  )
}

// ─── 고르기 ─────────────────────────────────────────────

export function ChoiceCard({ title, sub, onClick }: { title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" className={s.choiceCard} onClick={onClick}>
      <span className={s.choiceText}>
        <span className={s.choiceTitle}>{title}</span>
        <span className={s.choiceSub}>{sub}</span>
      </span>
      <ChevronIcon className={s.chevron} />
    </button>
  )
}

export function RadioCard({
  name,
  checked,
  title,
  note,
  onSelect,
  children,
}: {
  name: string
  checked: boolean
  title: string
  note?: string
  onSelect: () => void
  /** 골랐을 때 아래에 펼칠 것 */
  children?: ReactNode
}) {
  return (
    <label className={s.radioCard}>
      <span className={s.radioLine}>
        <input type="radio" name={name} checked={checked} onChange={onSelect} className={s.hiddenInput} />
        <span className={s.radioDot} />
        <span className={s.radioTitle}>{title}</span>
        {note && <span className={s.radioNote}>{note}</span>}
      </span>
      {checked && children && <span className={s.radioExtra}>{children}</span>}
    </label>
  )
}

export function RadioRow({
  name,
  checked,
  label,
  onSelect,
}: {
  name: string
  checked: boolean
  label: string
  onSelect: () => void
}) {
  return (
    <label className={s.radioRow}>
      <input type="radio" name={name} checked={checked} onChange={onSelect} className={s.hiddenInput} />
      <span className={s.radioDot} />
      <span>{label}</span>
    </label>
  )
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  /** 줄 글자가 없을 때만 */
  label?: string
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      className={s.switch}
      checked={checked}
      aria-label={label}
      onChange={(e) => onChange(e.currentTarget.checked)}
    />
  )
}

export function ToggleRow({
  label,
  sub,
  checked,
  onChange,
  plain,
}: {
  label: string
  sub?: string
  checked: boolean
  onChange: (next: boolean) => void
  /** 아래 선 없이 */
  plain?: boolean
}) {
  return (
    <label className={cx(s.toggleRow, plain && s.plain)}>
      <span className={s.toggleText}>
        <span>{label}</span>
        {sub && <span className={s.toggleSub}>{sub}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} />
    </label>
  )
}

// ─── 입력 ───────────────────────────────────────────────

export function UnderlineInput({
  label,
  large,
  strong,
  error,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  large?: boolean
  /** 비어 있어도 아래 선을 진하게(시안 S04b 이름 칸) */
  strong?: boolean
  error?: string | null
}) {
  const filled = typeof rest.value === 'string' && rest.value.length > 0
  return (
    <label className={s.field}>
      <span className="visually-hidden">{label}</span>
      <input
        className={cx(s.underline, large && s.large, (filled || strong) && s.filled, className)}
        aria-invalid={error ? true : undefined}
        {...rest}
      />
      {error && <span className={s.fieldError}>{error}</span>}
    </label>
  )
}

export function TextArea({
  label,
  short,
  error,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; short?: boolean; error?: string | null }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column' }}>
      <span className="visually-hidden">{label}</span>
      <textarea className={cx(s.textarea, short && s.short)} aria-invalid={error ? true : undefined} {...rest} />
      {error && <span className={s.fieldError}>{error}</span>}
    </label>
  )
}

export function InputRow({ children }: { children: ReactNode }) {
  return <div className={s.inputRow}>{children}</div>
}

// ─── 목록 ───────────────────────────────────────────────

export function ListRow({
  label,
  value,
  onClick,
  plain,
  chevron = true,
}: {
  label: ReactNode
  value?: ReactNode
  onClick?: () => void
  plain?: boolean
  chevron?: boolean
}) {
  return (
    <button type="button" className={cx(s.listRow, plain && s.plain)} onClick={onClick}>
      <span>{label}</span>
      <span className={s.listValue}>
        {value}
        {chevron && <ChevronIcon className={s.chevron} />}
      </span>
    </button>
  )
}

// ─── 칩과 배지 ───────────────────────────────────────────

export function HashChips({ tags }: { tags: readonly string[] }) {
  return (
    <div className={s.chips}>
      {tags.map((t) => (
        <span key={t} className={s.hashChip}>
          <span className={s.hash}>#</span>
          {t}
        </span>
      ))}
    </div>
  )
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className={s.pill}>{children}</span>
}

export function InkBadge({ children }: { children: ReactNode }) {
  return <span className={s.badgeInk}>{children}</span>
}

export function TintBadge({ children }: { children: ReactNode }) {
  return <span className={s.badgeTint}>{children}</span>
}

// ─── 사진 ───────────────────────────────────────────────

/** 사진 한 장. photo 가 없으면 tone 번째 사진 자리 색과 실루엣 */
export function Photo({
  photo,
  tone = 0,
  style,
  className,
}: {
  photo?: Pick<PhotoRef, 'url'> | null
  tone?: number
  style?: CSSProperties
  className?: string
}) {
  const bg = `var(--color-photo-${(tone % 8) + 1})`
  return (
    <div className={cx(s.photo, className)} style={{ '--photo-bg': bg, ...style } as CSSProperties}>
      {photo ? <img src={photo.url} alt="" draggable={false} /> : <Silhouette />}
    </div>
  )
}

/** 폴라로이드 카드. width 는 카드 바깥 너비, photoHeight 는 사진 높이 */
export function Polaroid({
  photo,
  tone,
  width,
  photoHeight,
  label,
  rotate = 0,
  selected,
  rank,
  tag,
  style,
}: {
  photo?: Pick<PhotoRef, 'url'> | null
  tone?: number
  width: number
  photoHeight: number
  /** 아래 이름. 없으면 얇은 여백만 */
  label?: string
  rotate?: number
  selected?: boolean
  /** 왼쪽 위 순위 숫자 */
  rank?: number
  /** 위 가운데 붙는 배지(나에게 관심 등) */
  tag?: ReactNode
  style?: CSSProperties
}) {
  return (
    <div
      className={cx(s.polaroid, selected && s.selected)}
      style={{ width, transform: rotate ? `rotate(${rotate}deg)` : undefined, ...style }}
    >
      <Photo photo={photo} tone={tone} style={{ height: photoHeight }} />
      {label !== undefined ? <div className={s.polaroidLabel}>{label}</div> : <div className={s.polaroidBlank} />}
      {rank !== undefined && <span className={s.rankBadge}>{rank}</span>}
      {selected && (
        <span className={s.checkBadge}>
          <CheckIcon size={14} />
        </span>
      )}
      {tag && <span className={s.topTag}>{tag}</span>}
    </div>
  )
}

/** 겹쳐 놓은 폴라로이드(시작, 홈, 연락처 화면의 장식). 자리는 시안의 px 값 */
export function PolaroidStack({
  height,
  width = 342,
  cards,
}: {
  height: number
  width?: number
  cards: {
    left: number
    top: number
    width: number
    photoHeight: number
    rotate: number
    tone: number
    photo?: Pick<PhotoRef, 'url'> | null
  }[]
}) {
  return (
    <div className={s.stack} style={{ width, maxWidth: '100%', height }} aria-hidden="true">
      {cards.map((c, i) => (
        <Polaroid
          key={i}
          width={c.width}
          photoHeight={c.photoHeight}
          rotate={c.rotate}
          tone={c.tone}
          photo={c.photo ?? null}
          style={{ left: c.left, top: c.top }}
        />
      ))}
    </div>
  )
}

/** S08 후보 격자의 사진 칸 */
export function PhotoTile({
  name,
  subtitle,
  photo,
  tone,
  viewed,
  tag,
  label,
  onClick,
}: {
  name: string
  subtitle: string
  photo?: Pick<PhotoRef, 'url'> | null
  tone?: number
  /** 프로필을 봤으면 오른쪽 위 체크 */
  viewed?: boolean
  tag?: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button type="button" className={s.tile} aria-label={label} onClick={onClick}>
      <Photo photo={photo} tone={tone} />
      <span className={s.shade} />
      {viewed && (
        <span className={s.tileCheck}>
          <CheckIcon size={14} />
        </span>
      )}
      {tag && <span className={s.tileTag}>{tag}</span>}
      <span className={s.tileCaption}>
        <span className={s.tileName}>{name}</span>
        <span>{subtitle}</span>
      </span>
    </button>
  )
}

/** 화면 위를 채우는 큰 사진(후보 프로필, 매칭 결과) */
export function HeroPhoto({
  photo,
  tone,
  height,
  radius = 32,
  topLeft,
  topCenter,
  topRight,
  onTap,
  tapLabel,
  children,
}: {
  photo?: Pick<PhotoRef, 'url'> | null
  tone?: number
  height: number
  radius?: number
  /** 사진을 누르면 할 일(다음 사진 등) */
  onTap?: () => void
  tapLabel?: string
  topLeft?: ReactNode
  topCenter?: ReactNode
  topRight?: ReactNode
  /** 아래쪽 흰 글자 */
  children?: ReactNode
}) {
  return (
    <div className={s.hero} style={{ height, borderRadius: `0 0 ${radius}px ${radius}px` }}>
      <Photo photo={photo} tone={tone} />
      <div className={s.shade} />
      {onTap && <button type="button" className={s.photoTap} aria-label={tapLabel} onClick={onTap} />}
      <div className={s.heroTop}>
        {topLeft ?? <span />}
        {topCenter}
        {topRight ?? <span />}
      </div>
      <div className={s.heroBottom}>{children}</div>
    </div>
  )
}

export function FloatButton({
  children,
  label,
  onClick,
}: {
  children: ReactNode
  label?: string
  onClick: () => void
}) {
  return (
    <button type="button" className={s.floatButton} aria-label={label} onClick={onClick}>
      {children}
    </button>
  )
}

export function FloatLabel({ children }: { children: ReactNode }) {
  return <span className={s.floatLabel}>{children}</span>
}

export function FloatBack({ onClick }: { onClick: () => void }) {
  return (
    <FloatButton label="뒤로" onClick={onClick}>
      <BackIcon />
    </FloatButton>
  )
}

export function Avatar({ photo, tone = 0 }: { photo?: Pick<PhotoRef, 'url'> | null; tone?: number }) {
  return <Photo photo={photo} tone={tone} className={s.avatar} />
}

export const bareButton = s.bareButton

// ─── 바텀시트 ────────────────────────────────────────────

/** 아래에서 올라오는 시트. 브라우저의 <dialog> 를 써서 포커스 가두기와 Esc 닫기를 그대로 얻습니다. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      d.focus() // 닫기 단추에 포커스 테두리가 먼저 보이지 않게 시트 자체에 포커스
    }
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={s.sheet}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // 바깥(배경) 누르면 닫기
      }}
    >
      <div className={s.sheetHandle}>
        <span />
      </div>
      <div className={s.sheetHead}>
        <h2 className={s.sheetTitle}>{title}</h2>
        <button type="button" className={s.iconButton} aria-label="닫기" onClick={onClose}>
          <CloseIcon size={22} />
        </button>
      </div>
      {children}
    </dialog>
  )
}

/**
 * 되돌릴 수 없는 일 앞에서 한 번 묻는 시트(수락·거절, 참가 취소, 탈퇴, 순위 저장 안 하고 나가기).
 * 확인 단추는 danger 면 검정(ink), 아니면 로즈입니다.
 */
export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel = '취소',
  danger,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  body: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <Stack gap={16}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: 'var(--color-text-sub)', whiteSpace: 'pre-line' }}>{body}</p>
        {error && <Fine align="center">{error}</Fine>}
        <Stack gap={8}>
          <Button variant={danger ? 'ink' : 'primary'} onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </Button>
          <Button variant="text" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
        </Stack>
      </Stack>
    </Sheet>
  )
}

// ─── 알림 줄(토스트) ──────────────────────────────────────

/**
 * 화면 아래에 잠깐 뜨는 한 줄. 오류 칸이 없는 화면의 실패와 '복사했어요' 같은 확인에 씁니다(시안 없음).
 * message 가 null 이면 숨깁니다. 4초 뒤 onClose 를 부릅니다.
 */
export function Toast({ message, onClose }: { message: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!message) return
    const t = setTimeout(onClose, 4000)
    return () => clearTimeout(t)
  }, [message, onClose])
  if (!message) return null
  return (
    <div className={s.toast} role="alert">
      {message}
    </div>
  )
}

// ─── 하단 탭 ────────────────────────────────────────────

export type Tab = 'home' | 'invite' | 'me'

/** invites 가 false 면(참가자 초대를 닫은 시즌) 초대 탭을 숨깁니다. */
export function TabBar({ active, invites, onSelect }: { active: Tab; invites: boolean; onSelect: (tab: Tab) => void }) {
  const tabs: { id: Tab; label: string; Icon: typeof HomeIcon }[] = [
    { id: 'home', label: '홈', Icon: HomeIcon },
    { id: 'invite', label: '초대', Icon: SendIcon },
    { id: 'me', label: '내 정보', Icon: PersonIcon },
  ]
  return (
    <nav className={s.tabs} aria-label="주요 메뉴">
      {tabs.filter((t) => invites || t.id !== 'invite').map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className={s.tab}
          aria-current={active === id ? 'page' : undefined}
          onClick={() => onSelect(id)}
        >
          <Icon size={26} filled={active === id} />
          {label}
        </button>
      ))}
    </nav>
  )
}

// ─── 일정 ───────────────────────────────────────────────

export interface TimelineItem {
  title: string
  sub: string
  state: 'done' | 'now' | 'later'
}

export function Timeline({ items }: { items: readonly TimelineItem[] }) {
  return (
    <ol className={s.timeline} style={{ listStyle: 'none', margin: 0, padding: '12px 0 0' }}>
      {items.map((it, i) => (
        <li key={it.title} className={s.tlItem} aria-current={it.state === 'now' ? 'step' : undefined}>
          <div className={s.tlRail}>
            <span className={cx(s.tlDot, it.state === 'done' && s.done, it.state === 'now' && s.now)} />
            {i < items.length - 1 && <span className={s.tlLine} />}
          </div>
          <div className={s.tlText}>
            <div className={cx(s.tlTitle, it.state === 'done' && s.done)}>
              {it.title}
              {it.state === 'now' && <TintBadge>지금</TintBadge>}
            </div>
            <div className={s.tlSub}>{it.sub}</div>
          </div>
        </li>
      ))}
    </ol>
  )
}
