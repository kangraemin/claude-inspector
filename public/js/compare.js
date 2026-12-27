// 두 요청에서 달라진 조각만 골라낸다. 화면은 건드리지 않는다.
import { bodyParts } from './parts.js';

export const GROUPS = ['messages', 'system', 'tools', 'settings'];
const MAX_CELLS = 4_000_000; // 이보다 크면 하나씩 맞춰 보지 않고 통째로 바뀐 것으로 본다
const CONTEXT = 2;

/** 순서를 지키며 같은 것을 최대한 짝지어 same, removed, added로 나눈다. */
export function diffSequence(a, b, keyOf = (x) => x) {
  const before = a.map(keyOf);
  const after = b.map(keyOf);
  let start = 0;
  while (start < a.length && start < b.length && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < a.length - start && end < b.length - start && before[a.length - 1 - end] === after[b.length - 1 - end]) end += 1;

  const rows = a.length - start - end;
  const cols = b.length - start - end;
  const same = (value) => ({ type: 'same', value });
  const out = b.slice(0, start).map(same);
  const removed = (i) => out.push({ type: 'removed', value: a[start + i] });
  const added = (j) => out.push({ type: 'added', value: b[start + j] });
  let i = 0;
  let j = 0;
  if (rows && cols && rows * cols <= MAX_CELLS) {
    const width = cols + 1;
    const longest = new Uint32Array((rows + 1) * width); // 여기부터 끝까지 짝지을 수 있는 가장 많은 수
    for (let r = rows - 1; r >= 0; r--) {
      for (let c = cols - 1; c >= 0; c--) {
        longest[r * width + c] = before[start + r] === after[start + c]
          ? longest[(r + 1) * width + c + 1] + 1
          : Math.max(longest[(r + 1) * width + c], longest[r * width + c + 1]);
      }
    }
    while (i < rows && j < cols) {
      if (before[start + i] === after[start + j]) { out.push(same(b[start + j])); i += 1; j += 1; }
      else if (longest[(i + 1) * width + j] >= longest[i * width + j + 1]) removed(i++);
      else added(j++);
    }
  }
  while (i < rows) removed(i++);
  while (j < cols) added(j++);
  return [...out, ...b.slice(b.length - end).map(same)];
}

/** 바뀐 줄과 그 둘레만 남기고, 같은 줄이 길게 이어지면 줄 수로 바꾼다. */
export function diffLines(before, after) {
  const lines = diffSequence(before.split('\n'), after.split('\n'));
  const near = lines.map((_, i) => lines.slice(Math.max(0, i - CONTEXT), i + CONTEXT + 1).some((line) => line.type !== 'same'));
  const out = [];
  lines.forEach((line, i) => {
    if (near[i]) out.push(line);
    else if (out.at(-1)?.type === 'skipped') out.at(-1).count += 1;
    else out.push({ type: 'skipped', count: 1 });
  });
  return out;
}

// 도구 호출과 그림은 고쳐지지 않는다. 다르면 다른 것이다
const canChange = (from, to) => from.type === to.type && !['toolCall', 'image'].includes(to.kind);
const changed = (before, after) => ({ type: 'changed', part: after, before, lines: diffLines(before.text, after.text) });

/** 차례가 있는 조각들. 잇달아 빠지고 들어온 같은 종류는 하나가 바뀐 것으로 본다. */
function inOrder(before, after) {
  const changes = [];
  const steps = diffSequence(before, after, (part) => `${part.type}\n${part.key}`);
  for (let i = 0; i < steps.length;) {
    if (steps[i].type === 'same') { i += 1; continue; }
    let end = i;
    while (end < steps.length && steps[end].type !== 'same') end += 1;
    const run = steps.slice(i, end);
    const removed = run.filter((step) => step.type === 'removed').map((step) => step.value);
    for (const { value } of run.filter((step) => step.type === 'added')) {
      const match = removed.findIndex((part) => canChange(part, value));
      changes.push(match < 0 ? { type: 'added', part: value } : changed(removed.splice(match, 1)[0], value));
    }
    changes.push(...removed.map((part) => ({ type: 'removed', part })));
    i = end;
  }
  return changes;
}

/** 이름으로 찾는 조각들. 순서만 바뀐 것은 달라진 것이 아니다. */
function byName(before, after) {
  const old = new Map(before.map((part) => [part.label, part]));
  const changes = [];
  for (const part of after) {
    const match = old.get(part.label);
    old.delete(part.label);
    if (!match) changes.push({ type: 'added', part });
    else if (match.key !== part.key) changes.push(changed(match, part));
  }
  return [...changes, ...[...old.values()].map((part) => ({ type: 'removed', part }))];
}

const sum = (parts) => parts.reduce((total, part) => total + part.bytes, 0);

export function compareBodies(before, after) {
  const [a, b] = [bodyParts(before), bodyParts(after)];
  return GROUPS.map((group) => {
    const [from, to] = [a, b].map((parts) => parts.filter((part) => part.group === group));
    const changes = (group === 'tools' || group === 'settings' ? byName : inOrder)(from, to);
    return { group, changes, same: to.length - changes.filter((c) => c.type !== 'removed').length, delta: sum(to) - sum(from) };
  });
}
