// 온보딩 화면 사이 이동. 내 정보(S15)에서 고치러 왔으면(?from=me) 그 묶음만 돌고 내 정보로 돌아갑니다.
import { useNavigate, useSearchParams } from 'react-router'
import { flowPath, nextScreen, prevScreen, type FlowScreen } from '../logic/flow'
import { paths } from './paths'
import { useBack } from './session'

/** 내 정보에서 고칠 때 함께 도는 화면 묶음 */
const EDIT_GROUPS: readonly (readonly FlowScreen[])[] = [['age', 'distance'], ['survey'], ['photos', 'intro', 'contact'], ['exclude'], ['crush']]

export function useFlowNav(screen: FlowScreen) {
  const navigate = useNavigate()
  const goBack = useBack()
  const [params] = useSearchParams()
  const fromMe = params.get('from') === 'me'
  const suffix = fromMe ? '?from=me' : ''
  const group = EDIT_GROUPS.find((g) => g.includes(screen)) ?? []
  return {
    fromMe,
    /** 다음 화면으로. to 를 주면 그 주소로(설문 문항 사이) */
    next(to?: string) {
      if (to) return void navigate(to + suffix)
      const n = nextScreen(screen)
      if (fromMe) return void navigate(n && group.includes(n) ? flowPath(n) + suffix : paths.me)
      navigate(n ? flowPath(n) : paths.home)
    },
    /** 앞 화면으로. 본인 인증(S02c)은 되돌릴 수 없어서 그 앞은 홈입니다. */
    back(fallback?: string) {
      const p = prevScreen(screen)
      if (fromMe) return goBack(fallback ?? paths.me)
      if (p === 'verify') return void navigate(paths.home)
      goBack(fallback ?? (p ? flowPath(p) : paths.home))
    },
  }
}
