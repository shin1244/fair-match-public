/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { msw } from 'msw/vite'
import { defineConfig } from 'vite'

// 개발 서버는 기본으로 목 서버(MSW)를 씁니다. Go 서버에 붙일 때는 VITE_MOCK=off npm run dev
// (그러면 /api 요청을 API_ORIGIN, 기본 http://localhost:8080 으로 넘깁니다).
export default defineConfig({
  plugins: [react(), msw()],
  server: {
    fs: { allow: ['..'] }, // ../design/tokens.css 를 그대로 가져다 씀
    proxy:
      process.env.VITE_MOCK === 'off'
        ? { '/api': process.env.API_ORIGIN ?? 'http://localhost:8080' }
        : undefined,
  },
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
