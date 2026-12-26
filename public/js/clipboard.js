const timers = new WeakMap();

/** 버튼 글자를 잠깐 바꿨다가 되돌린다. 연달아 눌러도 원래 글자로 돌아온다. */
export function flash(button, message, original, ms = 1500) {
  clearTimeout(timers.get(button));
  button.textContent = message;
  timers.set(button, setTimeout(() => { button.textContent = original(); }, ms));
}

export async function copyFrom(button, text, message, original) {
  try {
    await navigator.clipboard.writeText(text);
    flash(button, message, original);
  } catch (err) {
    console.error('copy failed', err);
  }
}
