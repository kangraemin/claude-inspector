// 저장한 캡처 파일을 읽어 확인한다. 남이 준 파일일 수 있어 아는 모양만 받는다. 화면은 건드리지 않는다.
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isListOf = (value, check) => value === undefined || (Array.isArray(value) && value.every(check));
const isText = (value) => value === undefined || typeof value === 'string';

const isBlock = (block) => isObject(block) && typeof block.type === 'string' && isText(block.text) && isText(block.name)
  && (block.content === undefined || typeof block.content === 'string' || isObject(block.content) || isListOf(block.content, (c) => isObject(c) && isText(c.text)));
const isContent = (content) => content === undefined || typeof content === 'string' || isListOf(content, isBlock);
const isMessage = (message) => isObject(message) && isContent(message.content);

function isBody(body) {
  if (body === null || body === undefined) return true;
  return isObject(body) && isText(body.model)
    && isListOf(body.messages, isMessage)
    && (isText(body.system) || isListOf(body.system, (s) => isObject(s) && isText(s.text)))
    && isListOf(body.tools, (tool) => isObject(tool) && isText(tool.name));
}

const isResponse = (response) => response === undefined || (isObject(response) && (!isObject(response.body) || (isContent(response.body.content) && isText(response.body.model))));

/** 캡처 파일이 아니면 오류를 던진다. */
export function parseCaptureFile(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list) || !list.length) throw new Error('not a capture file');
  return list.map((raw) => {
    if (!isObject(raw) || !('body' in raw) || !isBody(raw.body) || !isResponse(raw.response)) throw new Error('not a capture file');
    const { response } = raw;
    return {
      at: Number.isNaN(Date.parse(raw.at)) ? null : raw.at,
      ts: String(raw.ts ?? ''),
      method: String(raw.method ?? 'POST'),
      path: String(raw.path ?? ''),
      body: raw.body ?? null,
      isApiKey: Boolean(raw.isApiKey),
      sessionId: String(raw.sessionId ?? ''),
      ...(response && { response: { status: Number(response.status) || undefined, body: response.body ?? null, ...(response.error && { error: String(response.error) }) } }),
    };
  });
}
