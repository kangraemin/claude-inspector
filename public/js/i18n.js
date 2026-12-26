// 화면 언어. 고른 언어는 다음 실행에도 남는다.
import { LOCALES } from './locales.js';

const STORAGE_KEY = 'ci-lang';
const listeners = [];
let locale = globalThis.localStorage?.getItem(STORAGE_KEY) || (globalThis.navigator?.language?.startsWith('ko') ? 'ko' : 'en');

export const currentLocale = () => locale;

/** 없는 키는 키 이름을 그대로 돌려준다. */
export function t(key, vars = {}) {
  const value = key.split('.').reduce((node, part) => node?.[part], LOCALES[locale]) ?? key;
  if (typeof value !== 'string') return value;
  return value.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? vars[name] : whole));
}

export function onLocaleChange(listener) {
  listeners.push(listener);
}

export function toggleLocale() {
  locale = locale === 'ko' ? 'en' : 'ko';
  localStorage.setItem(STORAGE_KEY, locale);
  listeners.forEach((listener) => listener());
}

/** index.html에 적힌 data-i18n 자리를 채운다. */
export function renderStaticText() {
  document.documentElement.lang = locale;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-html]')) el.innerHTML = t(el.dataset.i18nHtml);
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
}
