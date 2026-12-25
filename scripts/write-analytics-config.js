// 빌드 직전에 GA 전송 키를 analytics-config.json(git 제외)으로 적는다. 키가 없으면 사용 기록을 보내지 않는 앱이 된다.
const fs = require('node:fs');
const path = require('node:path');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const measurementId = process.env.GA4_MEASUREMENT_ID || 'G-Q72NP8CB65';
const apiSecret = process.env.GA4_API_SECRET || '';
const out = path.join(__dirname, '..', 'analytics-config.json');

fs.writeFileSync(out, JSON.stringify(apiSecret ? { measurementId, apiSecret } : {}));
console.log(apiSecret ? 'analytics-config.json: 전송 키 넣음' : 'analytics-config.json: 전송 키 없음 — 사용 기록을 보내지 않는 빌드');
