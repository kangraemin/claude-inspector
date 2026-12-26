// 화면이 함께 보는 상태. 바꾸는 쪽이 필요한 부분만 다시 그린다.
export const MAX_CAPTURES = 50;

export const state = {
  captures: [], // 최신이 앞
  selectedId: null,
  tab: 'request',
  search: '',
  chip: null, // 고른 구조 칩의 key
  picked: new Set(), // AI 분석에 고른 요청 id
};

export const captureById = (id) => state.captures.find((entry) => entry.id === id);
export const selectedEntry = () => captureById(state.selectedId);
