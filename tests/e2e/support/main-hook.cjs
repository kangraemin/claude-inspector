// 앱보다 먼저 읽힌다(electron -r). 앱이 밖으로 보내는 요청을 가짜 서버로 돌리고, 나머지는 막는다.
// 테스트가 진짜 Anthropic API·사용 기록 서버를 건드리지 않게 하는 장치다.
const http = require('node:http');
const https = require('node:https');

https.request = (options, callback) => {
  if (options.hostname === 'api.anthropic.com') {
    return http.request({ ...options, hostname: '127.0.0.1', port: Number(process.env.FAKE_API_PORT) }, callback);
  }
  return http.request({ hostname: '127.0.0.1', port: 9, method: 'POST' }); // 아무도 듣지 않는 포트
};
