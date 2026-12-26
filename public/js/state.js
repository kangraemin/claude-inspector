// 화면이 함께 보는 상태. 바꾸는 쪽이 필요한 부분만 다시 그린다.
export const MAX_CAPTURES = 50;

export const state = {
  captures: [], // 최신이 앞
  selected: null, // 보고 있는 캡처. 목록에서 밀려나도 계속 볼 수 있다
  base: null, // Compare에서 직접 고른 이전 요청. 없으면 같은 대화의 바로 앞 요청과 비교한다
  tab: 'request',
  search: '',
  chip: null, // 고른 구조 칩의 key
  picked: new Set(), // AI 분석에 고른 요청 id
};

export const captureById = (id) => state.captures.find((entry) => entry.id === id);
