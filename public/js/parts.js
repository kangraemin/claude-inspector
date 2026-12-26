// 요청 본문을 조각으로 나눈다. 크기 지도와 비교가 같은 조각을 쓴다. 화면은 건드리지 않는다.
import { byteLength } from './format.js';

export const KINDS = ['system', 'tools', 'mcpTools', 'injected', 'user', 'answer', 'toolCall', 'toolResult', 'image', 'other'];

const REMINDER = /(<system-reminder>[\s\S]*?<\/system-reminder>)/;
const IMAGES = ['image', 'document'];
const textBytes = (text) => byteLength(text) - 2; // 따옴표는 뺀다
const pretty = (value) => (typeof value === 'string' ? value : JSON.stringify(value, null, 2));
/** cache_control은 요청마다 자리가 옮겨 다녀서 내용으로 치지 않는다. */
const withoutCacheMark = ({ cache_control: _mark, ...rest }) => rest;

/** Claude Code가 끼워 넣은 글과 나머지 글을 나눈다. 대화 중간의 system 메시지(훅 결과 등)는 전부 끼워 넣은 글이다. */
export function splitInjected(text, role) {
  if (role === 'system') return text.trim() ? [{ injected: true, text }] : [];
  return text.split(REMINDER).filter((piece) => piece.trim()).map((piece) => ({ injected: REMINDER.test(piece), text: piece }));
}

/** content가 글 하나여도 덩어리 목록으로 돌려준다. */
export function blocksOf(message) {
  if (typeof message?.content === 'string') return [{ type: 'text', text: message.content }];
  return Array.isArray(message?.content) ? message.content : [];
}

export const isToolCall = (block) => block.type === 'tool_use' || block.type === 'server_tool_use';

export function resultText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return content ? pretty(content) : '';
  return content.map((c) => {
    if (c.type === 'text') return c.text;
    return IMAGES.includes(c.type) ? `[${c.type}]` : pretty(c);
  }).join('\n');
}

const textPart = (group, kind, type, label, text) => ({ group, kind, type, label, text, key: text, bytes: textBytes(text) });
const dataPart = (group, kind, type, label, value, text = pretty(value)) => ({ group, kind, type, label, text, key: text, bytes: byteLength(value) });

function imagePart(label, block) {
  const text = `[${block.type} ${block.source?.media_type || ''} ${(byteLength(block) / 1024).toFixed(0)} KB]`;
  return { ...dataPart('messages', 'image', 'image', label, block, text), key: JSON.stringify(withoutCacheMark(block)) };
}

function messageParts(message, index, toolNames) {
  const isAnswer = message.role === 'assistant';
  const at = `messages[${index}] · ${message.role}`;
  return blocksOf(message).flatMap((block) => {
    if (block.type === 'text') {
      return splitInjected(block.text || '', message.role).map(({ injected, text }) => (
        textPart('messages', injected ? 'injected' : isAnswer ? 'answer' : 'user', injected ? 'injected' : `${message.role} text`, `${at} · ${injected && message.role !== 'system' ? 'system-reminder' : 'text'}`, text)));
    }
    if (isToolCall(block)) {
      toolNames.set(block.id, block.name);
      return [dataPart('messages', 'toolCall', 'tool_use', `${at} · ${block.type} ${block.name}`, block.input ?? {})];
    }
    if (block.tool_use_id) {
      const label = `${at} · ${block.type} (${toolNames.get(block.tool_use_id) || '?'})`;
      const images = Array.isArray(block.content) ? block.content.filter((c) => IMAGES.includes(c.type)) : [];
      const rest = images.length ? block.content.filter((c) => !images.includes(c)) : block.content;
      const text = resultText(rest);
      return [...(text ? [dataPart('messages', 'toolResult', 'tool_result', label, rest, text)] : []), ...images.map((image) => imagePart(label, image))];
    }
    if (IMAGES.includes(block.type)) return [imagePart(`${at} · ${block.type}`, block)];
    const content = withoutCacheMark(block);
    return [dataPart('messages', isAnswer ? 'answer' : 'other', block.type, `${at} · ${block.type}`, content, typeof block.thinking === 'string' ? block.thinking : pretty(content))];
  });
}

export function bodyParts(body) {
  const { system, tools, messages, ...settings } = body;
  const toolNames = new Map();
  const systemBlocks = typeof system === 'string' ? [{ text: system }] : system || [];
  return [
    ...Object.entries(settings).map(([name, value]) => dataPart('settings', 'other', name, name, value)),
    ...systemBlocks.map((block, i) => textPart('system', 'system', 'system', `system[${i}]`, block.text || '')),
    ...(tools || []).map((tool) => {
      const name = tool.name || tool.type || '?';
      return dataPart('tools', name.startsWith('mcp__') ? 'mcpTools' : 'tools', name, name, withoutCacheMark(tool));
    }),
    ...(messages || []).flatMap((message, i) => messageParts(message, i, toolNames)),
  ];
}

/** 종류별 크기. 다 더하면 요청 크기와 같다. 큰 것부터 돌려준다. */
export function sizeMap(body) {
  const total = byteLength(body);
  const parts = bodyParts(body);
  const structure = total - parts.reduce((sum, part) => sum + part.bytes, 0);
  const rows = KINDS.map((kind) => {
    const items = parts.filter((part) => part.kind === kind).sort((a, b) => b.bytes - a.bytes);
    const bytes = items.reduce((sum, part) => sum + part.bytes, 0) + (kind === 'other' ? structure : 0);
    return { kind, bytes, share: bytes / total, items };
  }).filter((row) => row.bytes > 0).sort((a, b) => b.bytes - a.bytes);
  return { total, rows };
}
