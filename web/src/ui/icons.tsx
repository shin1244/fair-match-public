// 시안(design/screens)에 쓰인 선 아이콘. 모두 24×24, currentColor.
import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 24, strokeWidth = 2, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const BackIcon = (p: P) => (
  <Svg {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Svg>
)

export const HelpIcon = (p: P) => (
  <Svg strokeWidth={1.8} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8" />
    <path d="M12 16.9h.01" />
  </Svg>
)

export const CloseIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 7l10 10M17 7L7 17" />
  </Svg>
)

export const ChevronIcon = (p: P) => (
  <Svg size={18} {...p}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
)

export const PlusIcon = (p: P) => (
  <Svg {...p}>
    <path d="M12 6v12M6 12h12" />
  </Svg>
)

export const CheckIcon = (p: P) => (
  <Svg strokeWidth={2.8} {...p}>
    <path d="M6 12.5l4 4 8-9" />
  </Svg>
)

export const HomeIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg strokeWidth={1.8} fill={filled ? 'currentColor' : 'none'} {...p}>
    <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />
  </Svg>
)

export const SendIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg strokeWidth={1.8} fill={filled ? 'currentColor' : 'none'} {...p}>
    <path d="M4 12l16-7-6 16-3-7z" />
  </Svg>
)

export const PersonIcon = ({ filled, ...p }: P & { filled?: boolean }) => (
  <Svg strokeWidth={1.8} fill={filled ? 'currentColor' : 'none'} {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1-5 15-5 16 0z" />
  </Svg>
)

/** 사진 자리의 실루엣(시안과 같은 모양). 실제 사진이 없을 때만 씁니다. */
export function Silhouette() {
  return (
    <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <circle cx="50" cy="42" r="17" fill="rgba(23,22,26,0.14)" />
      <path d="M16 100c0-21 15-32 34-32s34 11 34 32z" fill="rgba(23,22,26,0.14)" />
    </svg>
  )
}
