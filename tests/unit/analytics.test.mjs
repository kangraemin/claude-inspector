import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const root = new URL('../../', import.meta.url);
const { loadConfig } = require('../../main/analytics.js');
const missing = () => { throw new Error('no file'); };

test('설정이 없으면 전송 키가 빈 값이다', () => {
  assert.deepEqual(loadConfig({}, missing), { measurementId: '', apiSecret: '' });
});

test('빌드 설정을 읽고, 환경변수가 있으면 그 값을 쓴다', () => {
  const built = () => ({ measurementId: 'G-B', apiSecret: 'built' });
  assert.deepEqual(loadConfig({}, built), { measurementId: 'G-B', apiSecret: 'built' });
  assert.equal(loadConfig({ GA4_API_SECRET: 'env' }, built).apiSecret, 'env');
});

test('코드에 전송 키를 직접 적지 않는다', () => {
  assert.doesNotMatch(readFileSync(new URL('main/analytics.js', root), 'utf8'), /API_SECRET\s*\|\|\s*['"][^'"]+['"]/);
});

test('설정 파일은 git에서 빠지고 앱 파일에는 들어간다', () => {
  assert.equal(execFileSync('git', ['check-ignore', 'analytics-config.json'], { cwd: root }).toString().trim(), 'analytics-config.json');
  assert.ok(JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).build.files.includes('analytics-config.json'));
});
