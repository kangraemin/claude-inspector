import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanChart } from '../../public/js/flowchart.js';
import { LOCALES } from '../../public/js/locales.js';
import { markdownToHtml } from '../../public/js/markdown.js';

const { ko, en } = LOCALES;
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const keys = (value, at = '') => (value && typeof value === 'object' && !Array.isArray(value)
  ? Object.entries(value).flatMap(([k, v]) => keys(v, `${at}.${k}`)) : [at]);
const vars = (value) => JSON.stringify(value).match(/\{\w+\}/g)?.sort() || [];

test('한국어와 영어 문구는 키와 끼울 값이 같다', () => {
  assert.deepEqual(keys(ko).sort(), keys(en).sort());
  for (const key of keys(ko).filter((k) => !k.includes('tips'))) {
    const get = (o) => key.split('.').slice(1).reduce((v, k) => v[k], o);
    assert.deepEqual([...new Set(vars(get(ko)))], [...new Set(vars(get(en)))], key);
  }
});

test('index.html이 쓰는 문구 키가 모두 있다', () => {
  const used = [...read('public/index.html').matchAll(/data-i18n(?:-html|-title)?="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(used.length > 10);
  for (const key of used) assert.equal(typeof key.split('.').reduce((v, k) => v?.[k], ko), 'string', key);
});

test('팁 파일에 두 언어가 들어 있다', () => {
  const tips = JSON.parse(read('public/tips.json'));
  assert.ok(tips.ko.length && tips.en.length);
});

test('마크다운에 든 HTML은 글자로만 보인다', () => {
  const html = markdownToHtml('# <img src=x>\n- **굵게** `<b>`\n\n| 가 | 나 |\n|---|---|\n| <i>1</i> | 2 |');
  assert.doesNotMatch(html, /<img|<b>|<i>/);
  assert.match(html, /<strong>굵게<\/strong>/);
  assert.match(html, /<td>&lt;i&gt;1&lt;\/i&gt;<\/td>/);
});

test('흐름도 라벨에서 mermaid가 못 읽는 글자만 고친다', () => {
  assert.equal(cleanChart('A["say "hi""] --> B["mcp__x__y"]'), 'A["say \'hi\'"] --> B["mcp_x_y"]');
  assert.equal(cleanChart(`A["${'가'.repeat(80)}"]`), `A["${'가'.repeat(50)}"]`);
});
