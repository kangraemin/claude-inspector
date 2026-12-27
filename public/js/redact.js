// 나눠 줄 파일에서 알아볼 수 있는 개인정보를 가린다. 화면은 건드리지 않는다.
// 정해진 모양만 찾으므로 대화 속 이름이나 회사 이야기는 남는다.
const HOME = /(?:(?<![\w.])\/(?:Users|home)\/|[A-Za-z]:\\+Users\\+)([\p{L}\p{N}_][^/\\\s"'`),:;<>\]}]*)/gu;
const ENCODED_HOME = /(?<=-Users-)[\p{L}\p{N}_]+/gu; // Claude Code가 프로젝트 폴더 이름을 만드는 방식
const NOT_NAMES = new Set(['Shared', 'user', 'runner', 'root']);
// 캡처의 뼈대에 쓰이는 낱말과 이름이 같으면 경로 안에서만 가린다
const STRUCTURE = new Set(['claude', 'assistant', 'system', 'text', 'type', 'role', 'content', 'messages', 'model', 'tools', 'tool', 'name', 'input', 'body', 'id', 'path', 'method', 'response', 'status', 'session', 'usage', 'post']);
// 앞을 보는 (?<!…)가 없으면 그림처럼 긴 글에서 자리마다 다시 찾느라 멈춘다
const SECRETS = [
  /\bsk-[\w-]{16,}/g, // Anthropic, OpenAI
  /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|glpat-[\w-]{16,})/g,
  /\bxox[a-z]-[\w-]{10,}/g,
  /\bA(?:KIA|SIA)[A-Z0-9]{16}\b/g,
  /\bAIza[\w-]{30,}/g,
  /(?<![\w-])eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]+/g,
  /(?<=\bBearer )[\w.~+/-]{16,}=*/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
];
const NAMED_SECRET = /(?<![\w-])([\w-]*(?:api[_-]?key|secret|token|password|passwd))(\\?["']?\s*[=:]\s*\\?["']?)([^\s"',;&}]{8,})/gi;
const EMAIL = /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;
const KEPT_EMAIL = /^git@|@(?:example\.com|anthropic\.com)$/i;

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function mapStrings(value, fn, onKey = fn) {
  if (typeof value === 'string') return fn(value);
  if (Array.isArray(value)) return value.map((each) => mapStrings(each, fn, onKey));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, each]) => [onKey(key), mapStrings(each, fn, onKey)]));
  return value;
}

/** 홈 폴더 경로에서 컴퓨터 사용자 이름을 찾는다. */
function accountNames(value) {
  const names = new Set();
  mapStrings(value, (text) => {
    for (const [, name] of text.matchAll(HOME)) if (name.length >= 2 && name.length <= 64 && !NOT_NAMES.has(name) && !STRUCTURE.has(name.toLowerCase())) names.add(name);
    return text;
  });
  for (const name of [...names]) names.add(name.replace(/[^\p{L}\p{N}]/gu, '-')); // 프로젝트 폴더 이름에 쓰인 모양
  return [...names].sort((a, b) => b.length - a.length);
}

export function redact(captures) {
  const names = accountNames(captures);
  // 이름 앞뒤가 글자나 숫자면 다른 낱말이다. '_'와 '-'는 이름의 끝으로 본다
  const nameRe = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  const clean = (text) => {
    let out = SECRETS.reduce((acc, re) => acc.replace(re, '[SECRET]'), text)
      .replace(NAMED_SECRET, '$1$2[SECRET]')
      .replace(EMAIL, (email) => (KEPT_EMAIL.test(email) ? email : 'user@example.com'))
      .replace(/^([ \t]*Git user: ).+$/gm, '$1user');
    if (nameRe) out = out.replace(nameRe, 'user');
    return out
      .replace(HOME, (whole, name) => (name === 'Shared' ? whole : `${whole.slice(0, -name.length)}user`))
      .replace(ENCODED_HOME, 'user');
  };
  return mapStrings(captures, clean).map((capture) => (
    capture.body?.metadata ? { ...capture, body: { ...capture.body, metadata: mapStrings(capture.body.metadata, () => '[REDACTED]', (key) => key) } } : capture));
}
