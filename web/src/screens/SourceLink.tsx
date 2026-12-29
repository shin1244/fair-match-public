// 배포할 때는 실제 운영 버전의 전체 소스를 받을 수 있는 주소를 지정합니다.
const sourceUrl = import.meta.env.VITE_SOURCE_URL?.trim() || 'https://github.com/shin1244/fair-match-public'

export function SourceLink() {
  return (
    <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
      소스 코드
    </a>
  )
}
