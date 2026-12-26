// 분석 결과에 대해 Claude와 나누는 대화.
import { ai, askChat, failureText } from './ai-state.js';
import { $, esc, onAction } from './dom.js';
import { t } from './i18n.js';
import { markdownToHtml } from './markdown.js';
import { chatContext } from './prompts.js';

const TYPING = '<div class="chat-typing"><span></span><span></span><span></span></div>';

function bubbleHtml({ role, content }, streaming) {
  const body = role === 'user' ? esc(content) : markdownToHtml(content);
  const cursor = streaming ? (content ? '<span class="chat-cursor">▋</span>' : TYPING) : '';
  return `<div class="chat-bubble ${role}${streaming ? ' streaming' : ''}">${body}${cursor}</div>`;
}

const bubblesHtml = () => ai.chat.messages.map((m, i, all) => bubbleHtml(m, ai.chat.busy && i === all.length - 1)).join('');

export function chatHtml() {
  const disabled = ai.chat.busy ? ' disabled' : '';
  return `<div class="aiflow-chat">
    <div class="aiflow-chat-header">${t('aiflow.chatHeader')}</div>
    <div class="aiflow-chat-messages" id="aiflowChatMessages">${bubblesHtml()}</div>
    <div class="aiflow-chat-input">
      <textarea class="aiflow-chat-textarea" id="aiflowChatInput" rows="2" placeholder="${esc(t('aiflow.chatPlaceholder'))}"${disabled}></textarea>
      <button class="aiflow-chat-send" id="aiflowChatSend" data-action="sendChat"${disabled}>${t('aiflow.chatSend')}</button>
    </div>
  </div>`;
}

function render() {
  const box = $('aiflowChatMessages');
  if (!box) return; // 다른 탭을 보는 중이다. 돌아오면 chatHtml이 그린다
  box.innerHTML = bubblesHtml();
  box.scrollTop = box.scrollHeight;
  $('aiflowChatInput').disabled = ai.chat.busy;
  $('aiflowChatSend').disabled = ai.chat.busy;
}

async function sendMessage() {
  const input = $('aiflowChatInput');
  const text = input.value.trim();
  const { chat } = ai;
  if (!text || chat.busy) return;

  const answer = { role: 'assistant', content: '' };
  const history = chat.messages.filter((m) => !m.failed); // 오류 문구는 Claude에게 보내지 않는다
  const question = { role: 'user', content: text };
  chat.messages.push(question, answer);
  chat.busy = true;
  input.value = '';
  render();

  const result = await askChat({
    systemContext: chatContext(ai.result, ai.captures),
    messages: [...history, question].map(({ role, content }) => ({ role, content })),
  }, (chunk) => {
    answer.content += chunk;
    render();
  });
  if (!result) return;
  if (!result.success || !result.response.trim()) {
    question.failed = true;
    answer.failed = true;
    answer.content = `⚠ ${result.success ? t('aiflow.noAnswer') : failureText(result)}`;
  } else {
    answer.content = result.response;
  }
  chat.busy = false;
  render();
  if (document.activeElement === document.body) $('aiflowChatInput')?.focus();
}

export function initChat() {
  document.addEventListener('keydown', (event) => {
    // 한글을 조합하는 중의 Enter는 글자를 확정하는 키다
    if (event.target.id !== 'aiflowChatInput' || event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    sendMessage();
  });
}

onAction({ sendChat: sendMessage });
