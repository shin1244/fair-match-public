package rules

// ─── 6. 사진 결과 ──────────────────────────────────────────────────────
// 쓰는 곳: GET /seasons/{id}/photo-result. 호출자가 먼저 재매칭의 수락 마감이 지났는지 확인한다.

// MinPhotoVotes 는 알려 주는 데 필요한 표 수다. 한 표뿐이면 이어진 상대가 고른 사진이라고
// 짐작할 수 있어서 알리지 않는다.
const MinPhotoVotes = 2

// PhotoVotes 는 내 사진 한 장이 받은 표다(DB 의 photo_votes 뷰).
type PhotoVotes struct {
	PhotoID string
	Votes   int
}

// TopPhotos 는 가장 많은 표를 받은 사진의 id 다.
//
//   - 가장 많은 표가 MinPhotoVotes 보다 적으면 비어 있다(nil 이 아닌 빈 슬라이스).
//   - 표가 같으면 모두, votes 의 순서대로 돌려준다(호출자는 photos.position 순으로 넣는다).
//   - votes 는 바꾸지 않는다.
//
// 표 수는 나를 순위에 넣은 사람 수를 짐작하게 하므로 돌려주지 않는다.
func TopPhotos(votes []PhotoVotes) []string {
	best := MinPhotoVotes
	for _, v := range votes {
		best = max(best, v.Votes)
	}
	top := []string{}
	for _, v := range votes {
		if v.Votes == best {
			top = append(top, v.PhotoID)
		}
	}
	return top
}
