// 화면 연결의 공통 부분: 맨 위 loader(시즌, 나), 로그인 확인, 제출 중 상태, ?sheet= 시트, 오류 화면.
import { useCallback, useState } from 'react'
import {
  isRouteErrorResponse,
  Navigate,
  Outlet,
  ScrollRestoration,
  useLocation,
  useNavigate,
  useRouteError,
  useRouteLoaderData,
  useSearchParams,
  type ShouldRevalidateFunctionArgs,
} from 'react-router'
import { ApiError } from '../api/errors'
import type { Entry, Me, Season } from '../api/types'
import { MessageScreen } from '../screens/message'
import { api, currentSeason, isCode, messageOf, orNull, sid, unwrap } from './api'
import { paths, type Sheet } from './paths'

// ─── 맨 위 loader ─────────────────────────────────────────

export interface Session {
  season: Season | null
  /** 로그인하지 않았으면 null */
  me: Me | null
}

export async function rootLoader(): Promise<Session> {
  const [season, me] = await Promise.all([currentSeason(), orNull(unwrap(api.GET('/me')), 'unauthenticated')])
  return { season, me }
}

/** ?sheet= 만 바뀐 것(시트 열고 닫기)인지. 주소가 그대로인 다시 불러오기(revalidate)는 아님 */
export function onlySheetChanged(a: URL, b: URL): boolean {
  if (a.pathname !== b.pathname) return false
  const pa = new URLSearchParams(a.search)
  const pb = new URLSearchParams(b.search)
  if (pa.get('sheet') === pb.get('sheet')) return false
  pa.delete('sheet')
  pb.delete('sheet')
  return pa.toString() === pb.toString()
}

/**
 * 맨 위 loader 는 화면을 옮길 때마다 다시 부릅니다(로그인, 동의가 화면 사이에서 바뀌므로).
 * 시트만 열고 닫을 때는 부르지 않습니다.
 */
export function rootShouldRevalidate(args: ShouldRevalidateFunctionArgs): boolean {
  if (onlySheetChanged(args.currentUrl, args.nextUrl)) return false
  return true
}

/** 화면 loader 도 시트만 열고 닫을 때는 다시 부르지 않습니다. */
export function keepOnSheet(args: ShouldRevalidateFunctionArgs): boolean {
  if (onlySheetChanged(args.currentUrl, args.nextUrl) && !args.formMethod) return false
  return args.defaultShouldRevalidate
}

export function useSession(): Session {
  return useRouteLoaderData('root') as Session
}

/** 시즌이 있는 화면 안에서만 씁니다(Root 가 없을 때 안내를 보여 줌). */
export function useSeason(): Season {
  const s = useSession().season
  if (!s) throw new ApiError(404, 'not_found', '지금은 진행 중인 시즌이 없어요.')
  return s
}

/** 로그인한 화면 안에서만 씁니다(SignedIn 이 확인함). */
export function useMe(): Me {
  const me = useSession().me
  if (!me) throw new ApiError(401, 'unauthenticated', '로그인이 필요해요.')
  return me
}

/** 내 참가 상태. 참가하지 않았으면 null */
export function loadEntry(season: Season): Promise<Entry | null> {
  return orNull(unwrap(api.GET('/seasons/{season_id}/entry', { params: { path: sid(season) } })), 'not_found')
}

// ─── 틀 ──────────────────────────────────────────────────

export function Root() {
  const { season } = useSession()
  const navigate = useNavigate()
  return (
    <>
      {season ? (
        <Outlet />
      ) : (
        <MessageScreen
          eyebrow="FAIR MATCH"
          title={'지금은 진행 중인\n시즌이 없어요'}
          lead="다음 시즌이 열리면 이 주소에서 참가 신청을 받아요."
          primary={{ label: '다시 확인하기', onClick: () => navigate(0) }}
        />
      )}
      <ScrollRestoration />
    </>
  )
}

/** 로그인해야 들어올 수 있는 화면들 */
export function SignedIn() {
  const { me } = useSession()
  const location = useLocation()
  if (!me) return <Navigate to={paths.start} replace state={{ from: location.pathname }} />
  return <Outlet />
}

/** 로그인하면 볼 일이 없는 화면들(시작, 위치 확인, 가입 정보, 휴대폰 인증, 가입 링크) */
export function GuestOnly() {
  const { me } = useSession()
  if (me) return <Navigate to={paths.home} replace />
  return <Outlet />
}

// ─── 제출 중 상태 ─────────────────────────────────────────

/**
 * 버튼을 눌러 서버에 쓰는 일 하나. busy 동안 버튼을 막고, 실패하면 error 에 서버 문장을 둡니다.
 * 로그인이 풀렸으면(401) 시작 화면으로 보냅니다. onError 가 true 를 돌려주면 error 에 두지 않습니다.
 */
export function useRun() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()
  const run = useCallback(
    async (fn: () => Promise<unknown>, onError?: (e: ApiError) => boolean): Promise<boolean> => {
      setBusy(true)
      setError(null)
      try {
        await fn()
        return true
      } catch (e) {
        if (isCode(e, 'unauthenticated')) navigate(paths.start, { replace: true })
        else if (!(e instanceof ApiError && onError?.(e))) setError(messageOf(e))
        return false
      } finally {
        setBusy(false)
      }
    },
    [navigate],
  )
  const clear = useCallback(() => setError(null), [])
  return { busy, error, setError, clear, run }
}

// ─── ?sheet= 시트 ────────────────────────────────────────

/**
 * 주소의 ?sheet= 로 여는 시트(규칙, 일정, 신고 등). 열 때 기록을 하나 쌓아서
 * 휴대폰의 뒤로 가기로 닫히게 하고, 닫기 단추는 그 기록을 되돌립니다.
 */
export function useSheet<T extends string = Sheet>() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const sheet = params.get('sheet') as T | null
  const open = (name: T) =>
    setParams(
      (p) => {
        p.set('sheet', name)
        return p
      },
      { preventScrollReset: true, state: { sheetPushed: true } },
    )
  const close = () => {
    if ((location.state as { sheetPushed?: boolean } | null)?.sheetPushed) navigate(-1)
    else
      setParams(
        (p) => {
          p.delete('sheet')
          return p
        },
        { replace: true, preventScrollReset: true },
      )
  }
  return { sheet, open, close }
}

/** 뒤로 가기. 이 앱 안에서 온 기록이 없으면(주소로 바로 들어옴) fallback 으로 갑니다. */
export function useBack() {
  const navigate = useNavigate()
  return (fallback: string) => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
    if (idx > 0) navigate(-1)
    else navigate(fallback, { replace: true })
  }
}

// ─── 오류 화면 ────────────────────────────────────────────

/**
 * 화면을 불러오다 실패했을 때. 로그인이 풀렸으면 시작으로, 참가자가 아니거나 단계가 지났으면 홈으로 보냅니다.
 */
export function RouteError() {
  const e = useRouteError()
  const navigate = useNavigate()
  if (isCode(e, 'unauthenticated')) return <Navigate to={paths.start} replace />
  if (isCode(e, 'not_participant', 'phase_closed', 'onboarding_incomplete')) return <Navigate to={paths.home} replace />
  const notFound = (isRouteErrorResponse(e) && e.status === 404) || isCode(e, 'not_found')
  if (notFound) {
    return (
      <MessageScreen
        eyebrow="404"
        title={'찾을 수 없는\n화면이에요'}
        lead={isCode(e, 'not_found') ? e.message : '주소가 바뀌었거나 지난 시즌의 화면이에요.'}
        primary={{ label: '홈으로', onClick: () => navigate(paths.home, { replace: true }) }}
      />
    )
  }
  if (import.meta.env.DEV && !(e instanceof ApiError)) console.error(e)
  return (
    <MessageScreen
      title={isCode(e, 'network') ? '연결이\n끊겼어요' : '문제가\n생겼어요'}
      lead={messageOf(e)}
      primary={{ label: '다시 시도', onClick: () => navigate(0) }}
      secondary={{ label: '홈으로', onClick: () => navigate(paths.home, { replace: true }) }}
    />
  )
}
