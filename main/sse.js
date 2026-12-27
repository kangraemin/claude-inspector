// 스트리밍(SSE) 응답을 메시지 하나로 되돌린다.
function applyDelta(block, delta) {
  if (delta.type === 'text_delta') block.text = (block.text || '') + delta.text;
  if (delta.type === 'thinking_delta') block.thinking = (block.thinking || '') + delta.thinking;
  if (delta.type === 'signature_delta') block.signature = delta.signature;
  if (delta.type === 'input_json_delta') block._json = (block._json || '') + delta.partial_json;
}

function closeBlock(block) {
  if (block._json === undefined) return;
  try { block.input = JSON.parse(block._json || '{}'); } catch { block.input = block._json; }
  delete block._json;
}

function applyEvent(msg, event) {
  if (event.type === 'message_start') return { ...event.message, _streaming: true };
  if (!msg) return msg;
  const block = msg.content?.[event.index];
  if (event.type === 'content_block_start') {
    msg.content = msg.content || [];
    msg.content[event.index] = { ...event.content_block };
  }
  if (event.type === 'content_block_delta' && block) applyDelta(block, event.delta);
  if (event.type === 'content_block_stop' && block) closeBlock(block);
  if (event.type === 'message_delta') {
    Object.assign(msg, event.delta);
    if (event.usage) msg.usage = { ...msg.usage, ...event.usage };
  }
  return msg;
}

function parseSseStream(text) {
  let msg = null;
  for (const chunk of text.split(/\r?\n\r?\n/)) {
    const data = chunk.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('\n');
    if (!data) continue;
    try { msg = applyEvent(msg, JSON.parse(data)); } catch { /* 깨진 조각은 건너뛴다 */ }
  }
  // 중간에 끊긴 답도 그때까지 온 만큼 보여 준다
  for (const block of msg?.content || []) if (block) closeBlock(block);
  return msg;
}

module.exports = { parseSseStream };
