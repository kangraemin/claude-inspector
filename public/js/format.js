export function formatTokens(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

export const byteLength = (value) => new TextEncoder().encode(JSON.stringify(value)).length;

/** 응답이 오기 전의 어림값이다. JSON은 대략 3.5바이트가 토큰 하나다. */
export const estimateTokens = (bytes) => Math.ceil(bytes / 3.5);
