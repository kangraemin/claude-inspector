// 앱이 죽었을 때만 Sentry로 알린다. 키가 든 헤더는 보내기 전에 지운다.
const Sentry = require('@sentry/electron/main');

const SECRET_HEADERS = ['x-api-key', 'X-Api-Key', 'authorization', 'Authorization'];

function withoutSecrets(event) {
  for (const { data } of event.breadcrumbs || []) {
    if (data) for (const name of SECRET_HEADERS) delete data[name];
  }
  return event;
}

function init() {
  Sentry.init({
    dsn: process.env.SENTRY_DSN || process.env.SENTRY_CLIENT_KEY || '',
    environment: process.env.NODE_ENV || 'development',
    release: `claude-inspector@${require('../package.json').version}`,
    beforeSend: withoutSecrets,
  });
}

module.exports = { init, withoutSecrets };
