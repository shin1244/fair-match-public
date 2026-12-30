// 숫자를 구름 모양으로 그릴 때 쓰는 동그라미들의 자리입니다. 숫자의 획을 따라 동그라미를 늘어놓습니다.

export interface Puff {
  /** 자리와 반지름. 숫자 높이가 1 입니다 */
  x: number
  y: number
  r: number
  /** 부푸는 박자. 동그라미마다 달라야 구름처럼 보입니다 */
  phase: number
  /** 1초에 도는 각도(라디안) */
  speed: number
}

type Point = readonly [number, number]

const DIGIT_WIDTH = 0.62
const DIGIT_GAP = 0.36
/** 동그라미의 평균 반지름. 이보다 크면 6, 8, 9의 구멍이 메워집니다 */
const RADIUS = 0.125
const SPACING = 0.1

const line = (...points: Point[]): Point[] => points

/** 타원의 일부. 각도는 도, 오른쪽이 0이고 시계 방향 */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] {
  const n = 48
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / n) * Math.PI) / 180
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] as const
  })
}

const SIX = [[...arc(0.56, 0.62, 0.5, 0.56, 255, 180), ...arc(0.31, 0.69, 0.25, 0.24, 180, -180)]]

const STROKES: Record<string, readonly Point[][]> = {
  '0': [arc(0.31, 0.5, 0.26, 0.42, 0, 360)],
  '1': [line([0.14, 0.24], [0.36, 0.08], [0.36, 0.92])],
  '2': [[...arc(0.31, 0.32, 0.25, 0.24, 190, 385), ...line([0.07, 0.92], [0.57, 0.92])]],
  '3': [arc(0.27, 0.29, 0.25, 0.21, 205, 450), arc(0.27, 0.71, 0.29, 0.22, 270, 515)],
  '4': [line([0.44, 0.92], [0.44, 0.08], [0.02, 0.66], [0.62, 0.66])],
  '5': [[...line([0.54, 0.08], [0.13, 0.08], [0.1, 0.46]), ...arc(0.28, 0.66, 0.29, 0.26, 235, 505)]],
  '6': SIX,
  '7': [line([0.04, 0.08], [0.58, 0.08], [0.24, 0.92])],
  '8': [arc(0.31, 0.28, 0.2, 0.2, 90, 450), arc(0.31, 0.71, 0.25, 0.22, -90, 270)],
  '9': SIX.map((s) => s.map(([x, y]) => [DIGIT_WIDTH - x, 1 - y] as const)),
}

/** 꺾은선을 따라 같은 간격으로 점을 찍습니다. */
function walk(points: readonly Point[], spacing: number): Point[] {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i]![0], y - points[i]![1]))
  const total = lengths.reduce((a, b) => a + b, 0)
  const n = Math.max(1, Math.round(total / spacing))
  const out: Point[] = []
  let seg = 0
  let passed = 0
  for (let k = 0; k <= n; k++) {
    const at = (total * k) / n
    while (seg < lengths.length - 1 && passed + lengths[seg]! < at) passed += lengths[seg++]!
    const t = lengths[seg]! === 0 ? 0 : Math.min(1, (at - passed) / lengths[seg]!)
    const [ax, ay] = points[seg]!
    const [bx, by] = points[seg + 1]!
    out.push([ax + (bx - ax) * t, ay + (by - ay) * t])
  }
  return out
}

/** 0 이상 1 미만. 같은 자리에는 늘 같은 값이 나와서 다시 그려도 모양이 바뀌지 않습니다. */
function noise(i: number, salt: number): number {
  const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return v - Math.floor(v)
}

/** 숫자 하나를 이루는 동그라미들. width 는 글자들의 전체 너비입니다. */
export function numberPuffs(value: number): { puffs: Puff[]; width: number } {
  const digits = String(Math.max(0, Math.trunc(value)))
  const puffs: Puff[] = []
  ;[...digits].forEach((d, i) => {
    const left = RADIUS + i * (DIGIT_WIDTH + DIGIT_GAP)
    for (const stroke of STROKES[d]!) {
      for (const [x, y] of walk(stroke, SPACING)) {
        const k = puffs.length + 1
        puffs.push({
          x: left + x + (noise(k, 1) - 0.5) * 0.035,
          y: y + (noise(k, 2) - 0.5) * 0.035,
          r: RADIUS * (0.8 + noise(k, 3) * 0.48),
          phase: noise(k, 4) * Math.PI * 2,
          speed: 0.7 + noise(k, 5) * 0.6,
        })
      }
    }
  })
  return { puffs, width: digits.length * DIGIT_WIDTH + (digits.length - 1) * DIGIT_GAP + RADIUS * 2 }
}
