import '@fontsource/noto-serif-kr/700.css'
import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { devRoutes, routes } from './app/router'

// 개발 서버는 목 서버(MSW)로 돌립니다. Go 서버에 붙일 때는 VITE_MOCK=off npm run dev
async function enableMocks() {
  if (!import.meta.env.DEV || import.meta.env.VITE_MOCK === 'off') return
  const { network } = await import('virtual:msw')
  const { handlers } = await import('./mocks/handlers')
  network.configure({ handlers, onUnhandledFrame: 'bypass' }) // 화면 주소, 글꼴 같은 요청은 그대로 보냄
  await network.enable()
}

await enableMocks()

const router = createBrowserRouter([...devRoutes, ...routes])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
