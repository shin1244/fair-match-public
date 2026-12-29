// 주소표(app/paths.ts)대로 화면을 연결합니다. 화면 하나 = 주소 하나 = 앱 딥링크 하나.
import { useNavigate, type RouteObject } from 'react-router'
import { MessageScreen } from '../screens/message'
import { candidateLoader, CandidateRoute, candidatesLoader, CandidatesRoute, interestLoader, InterestRoute, rankingLoader, RankingRoute } from './routes/candidates'
import { AreaRoute, inviteLoader, InviteRoute, PhoneRoute, signUpInfoLoader, SignUpInfoRoute, StartRoute } from './routes/join'
import { homeLoader, HomeRoute, meLoader, MeRoute } from './routes/main'
import { feedbackLoader, FeedbackRoute, matchLoader, MatchRoute, photoResultLoader, PhotoResultRoute } from './routes/match'
import {
  ageLoader,
  AgeRoute,
  consentLoader,
  ConsentRoute,
  contactLoader,
  ContactRoute,
  crushLoader,
  CrushRoute,
  excludeLoader,
  ExcludeRoute,
  introLoader,
  IntroRoute,
  photosLoader,
  PhotosRoute,
  surveyLoader,
  SurveyRoute,
} from './routes/onboarding'
import { GuestOnly, keepOnSheet, Root, rootLoader, rootShouldRevalidate, RouteError, SignedIn } from './session'

function NotFound() {
  const navigate = useNavigate()
  return (
    <MessageScreen
      eyebrow="404"
      title={'찾을 수 없는\n화면이에요'}
      lead="주소가 바뀌었거나 지난 시즌의 화면이에요."
      primary={{ label: '홈으로', onClick: () => navigate('/home', { replace: true }) }}
    />
  )
}

/** 화면마다 시트만 열고 닫을 때는 다시 불러오지 않게 */
const screens = (list: RouteObject[]): RouteObject[] => list.map((r) => ({ shouldRevalidate: keepOnSheet, ...r }))

export const routes: RouteObject[] = [
  {
    id: 'root',
    path: '/',
    loader: rootLoader,
    shouldRevalidate: rootShouldRevalidate,
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      {
        element: <GuestOnly />,
        errorElement: <RouteError />,
        children: screens([
          { index: true, element: <StartRoute /> }, // S01
          { path: 'login', element: <PhoneRoute key="login" mode="login" /> },
          { path: 'join', element: <AreaRoute /> }, // S02
          { path: 'join/info', loader: signUpInfoLoader, element: <SignUpInfoRoute /> }, // S02b
          { path: 'join/phone', element: <PhoneRoute key="signup" mode="signup" /> }, // S02c
          { path: 'i/:code', loader: inviteLoader, element: <InviteRoute /> },
        ]),
      },
      {
        element: <SignedIn />,
        errorElement: <RouteError />,
        children: screens([
          { path: 'join/consent', loader: consentLoader, element: <ConsentRoute /> },
          { path: 'join/age', loader: ageLoader, element: <AgeRoute /> }, // S03
          { path: 'join/survey/:n', loader: surveyLoader, element: <SurveyRoute /> },
          { path: 'join/photos', loader: photosLoader, element: <PhotosRoute /> }, // S04
          { path: 'join/intro', loader: introLoader, element: <IntroRoute /> }, // S04b
          { path: 'join/contact', loader: contactLoader, element: <ContactRoute /> },
          { path: 'join/exclude', loader: excludeLoader, element: <ExcludeRoute /> }, // S05
          { path: 'join/crush', loader: crushLoader, element: <CrushRoute /> }, // S05b
          { path: 'home', loader: homeLoader, element: <HomeRoute /> }, // S06, S06b
          { path: 'me', loader: meLoader, element: <MeRoute /> }, // S15
          { path: 'candidates', loader: candidatesLoader, element: <CandidatesRoute /> }, // S08, S08d
          { path: 'candidates/interest', loader: interestLoader, element: <InterestRoute /> }, // S08c
          { path: 'candidates/:userId', loader: candidateLoader, element: <CandidateRoute /> }, // S09
          { path: 'ranking', loader: rankingLoader, element: <RankingRoute /> }, // S10
          { path: 'match', loader: matchLoader, element: <MatchRoute /> }, // S11, S12, S12b, S13
          { path: 'match/feedback', loader: feedbackLoader, element: <FeedbackRoute /> }, // S16
          { path: 'photo-result', loader: photoResultLoader, element: <PhotoResultRoute /> }, // S17
        ]),
      },
      { path: '*', element: <NotFound /> },
    ],
  },
]

/** 개발할 때만: 화면 갤러리(/dev). 빌드에는 들어가지 않습니다. */
export const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      { path: '/dev', lazy: () => import('../dev/Gallery').then((m) => ({ Component: m.GalleryIndex })) },
      { path: '/dev/:id', lazy: () => import('../dev/Gallery').then((m) => ({ Component: m.GalleryScreen })) },
    ]
  : []
