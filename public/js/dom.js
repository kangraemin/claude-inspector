// 화면을 만드는 모듈들이 함께 쓰는 작은 도구.
export const $ = (id) => document.getElementById(id);

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** 글과 속성값 어디에 넣어도 안전하게 바꾼다. */
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

const handlers = {};

/**
 * data-action="이름"이 붙은 요소를 누르면 불릴 함수를 등록한다.
 * 화면을 다시 그려도 등록은 한 번이면 된다. 겹쳐 있으면 가장 안쪽 것만 불린다.
 */
export function onAction(map) {
  Object.assign(handlers, map);
}

export function listenActions() {
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (el && !el.disabled) handlers[el.dataset.action](el, event);
  });
}
