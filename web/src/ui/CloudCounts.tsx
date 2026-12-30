// 구름처럼 천천히 부푸는 참가자 수(시작 화면).
import { useEffect, useRef } from 'react'
import { numberPuffs, type Puff } from '../logic/puffs'
import s from './ui.module.css'

const WIDTH = 342
const HEIGHT = 300
/** 숫자 높이의 최댓값(px). 자릿수가 많으면 너비에 맞춰 줄입니다 */
const MAX_SIZE = 112
/** 옆에 붙는 이름표가 들어갈 너비 */
const LABEL = 60

/** 그늘, 몸, 빛 순서로 겹쳐 칠합니다. */
const WOMEN = ['#E79DB0', '#F4BECB', '#FBDDE4'] as const
const MEN = ['#A3B2CC', '#C2CDE0', '#E0E6F0'] as const

interface Cloud {
  puffs: Puff[]
  colors: readonly [string, string, string]
  size: number
  left: number
  top: number
  /** 숫자의 너비(높이가 1 일 때) */
  width: number
  /** 떠다니는 박자 */
  phase: number
}

function clouds(women: number, men: number): [Cloud, Cloud] {
  const w = numberPuffs(women)
  const m = numberPuffs(men)
  const size = Math.min(MAX_SIZE, (WIDTH - LABEL) / Math.max(w.width, m.width))
  const pad = size * 0.16
  return [
    { ...w, colors: WOMEN, size, left: 0, top: pad, phase: 0 },
    { ...m, colors: MEN, size, left: WIDTH - m.width * size, top: HEIGHT - size - pad - 4, phase: 2.4 },
  ]
}

/** 처음에 동그라미가 하나씩 피어나는 정도(0~1). 끝에서 살짝 부풀었다 돌아옵니다. */
function bloom(t: number, i: number): number {
  const p = Math.min(1, Math.max(0, (t - i * 0.022) / 0.9))
  return 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2
}

function paint(ctx: CanvasRenderingContext2D, list: readonly Cloud[], t: number, still: boolean) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT)
  for (const c of list) {
    const lift = still ? 0 : Math.sin(t * 0.55 + c.phase) * 5
    const sway = still ? 0 : Math.sin(t * 0.38 + c.phase * 1.7) * 3
    const spots = c.puffs.map((p, i) => {
      const breath = Math.sin(t * p.speed + p.phase)
      return {
        x: c.left + sway + (p.x + Math.cos(t * p.speed * 0.7 + p.phase) * 0.012) * c.size,
        y: c.top + lift + (p.y + breath * 0.014) * c.size,
        r: p.r * (1 + breath * 0.15) * (still ? 1 : bloom(t, i)) * c.size,
      }
    })
    const layers = [
      { dx: 0.012, dy: 0.05, scale: 1.02 },
      { dx: 0, dy: 0, scale: 1 },
      { dx: -0.02, dy: -0.035, scale: 0.66 },
    ]
    layers.forEach((l, i) => {
      ctx.fillStyle = c.colors[i]!
      ctx.beginPath()
      for (const p of spots) {
        const r = Math.max(0, p.r * l.scale)
        const x = p.x + l.dx * c.size
        const y = p.y + l.dy * c.size
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
      ctx.fill()
    })
  }
}

/** 숫자 옆, 숫자의 아랫줄에 맞춘 이름표 */
function CloudLabel({ cloud, side, children }: { cloud: Cloud; side: 'left' | 'right'; children: string }) {
  const edge = side === 'right' ? cloud.left + cloud.width * cloud.size : WIDTH - cloud.left
  return (
    <span
      className={s.cloudLabel}
      style={{
        [side === 'right' ? 'left' : 'right']: `${((edge + 13) / WIDTH) * 100}%`,
        bottom: `${((HEIGHT - cloud.top - cloud.size) / HEIGHT) * 100}%`,
        textAlign: side === 'right' ? 'left' : 'right',
      }}
      aria-hidden="true"
    >
      {children}
    </span>
  )
}

export function CloudCounts({ women, men }: { women: number; men: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [w, m] = clouds(women, men)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const list = clouds(women, men)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const scale = Math.min(2, window.devicePixelRatio || 1)
    el.width = WIDTH * scale
    el.height = HEIGHT * scale
    ctx.scale(scale, scale)

    let frame = 0
    let last = 0
    let t = 0
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      // 느린 움직임이라 1초에 30번이면 충분합니다.
      if (now - last < 32) return
      // 다른 탭에 갔다 오면 멈춘 데서 이어집니다.
      t += last ? Math.min(0.1, (now - last) / 1000) : 0
      last = now
      paint(ctx, list, t, false)
    }
    const start = () => {
      cancelAnimationFrame(frame)
      if (reduce.matches) paint(ctx, list, 0, true)
      else frame = requestAnimationFrame(tick)
    }
    start()
    reduce.addEventListener('change', start)
    return () => {
      cancelAnimationFrame(frame)
      reduce.removeEventListener('change', start)
    }
  }, [women, men])

  return (
    <div className={s.clouds}>
      <canvas ref={canvas} aria-hidden="true" />
      <CloudLabel cloud={w} side="right">{'여자\n참가자'}</CloudLabel>
      <CloudLabel cloud={m} side="left">{'남자\n참가자'}</CloudLabel>
      <p className="visually-hidden">{`지금 참가자는 여자 ${women}명, 남자 ${men}명이에요.`}</p>
    </div>
  )
}
