// 같은 대화에서 나온 요청을 묶는다. 첫 사용자 메시지는 대화 내내 그대로라 그 글로 번호를 만든다.
const INJECTED = [
  /<system-reminder>[\s\S]*?<\/system-reminder>/g,
  /<command-message>[\s\S]*?<\/command-message>/g,
  /<command-name>[\s\S]*?<\/command-name>/g,
  /<command-args>[\s\S]*?<\/command-args>/g,
  /<local-command-[\s\S]*?<\/local-command-[^>]*>/g,
];

function textOf(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((c) => c.type === 'text').map((c) => c.text || '').join('');
}

/** 메시지가 하나뿐이면 어느 대화인지 알 수 없어 요청마다 따로 둔다. */
function sessionIdOf(body, requestId) {
  const messages = body?.messages;
  const firstUser = Array.isArray(messages) && messages.length > 1 && messages.find((m) => m.role === 'user');
  if (!firstUser) return `session-${requestId}`;
  const typed = INJECTED.reduce((text, re) => text.replace(re, ''), textOf(firstUser.content)).trim().slice(0, 200);
  let hash = 0;
  for (let i = 0; i < typed.length; i++) hash = ((hash << 5) - hash + typed.charCodeAt(i)) | 0;
  return `session-${Math.abs(hash).toString(36)}`;
}

module.exports = { sessionIdOf };
