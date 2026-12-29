package matchcore

// splitMix64 는 시드 하나로 난수열을 만드는 작은 생성기다(SplitMix64).
//
// 표준 라이브러리의 난수 대신 직접 둔 이유는 재현성이다. 결과를 공개하고
// 누구나 다시 계산해 볼 수 있어야 하므로, Go 버전이나 다른 언어로 옮긴
// 구현에서도 같은 시드가 같은 수열을 내야 한다. 이 생성기는 아래 다섯 줄이
// 전부라서 어디서든 똑같이 옮길 수 있다.
type splitMix64 struct {
	state uint64
}

func newRNG64(seed uint64) *splitMix64 {
	return &splitMix64{state: seed}
}

func (r *splitMix64) next() uint64 {
	r.state += 0x9e3779b97f4a7c15
	z := r.state
	z = (z ^ (z >> 30)) * 0xbf58476d1ce4e5b9
	z = (z ^ (z >> 27)) * 0x94d049bb133111eb
	return z ^ (z >> 31)
}

// bits 는 위쪽 n 비트를 돌려준다. 1 <= n <= 63.
func (r *splitMix64) bits(n uint) uint64 {
	return r.next() >> (64 - n)
}
