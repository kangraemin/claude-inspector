// 모델별 정가($/100만 토큰). https://platform.claude.com/docs/en/about-claude/pricing
// 가격을 고칠 때 PRICING_DATE도 함께 바꾼다. 표에 없는 모델은 짐작하지 않고 null을 돌려준다.
(function (root) {
  const PRICING_DATE = '2026-12-25';
  const TABLE = [
    [['fable-5-2', 'mythos-5-2'], 8, 40, 0.2],
    [['fable-5-1', 'mythos-5-1'], 10, 50, 0.25],
    [['fable-5', 'mythos-5'], 10, 50, 1],
    [['opus-5-6', 'opus-5-5'], 4, 20, 0.2],
    [['opus-5', 'opus-4-8', 'opus-4-7', 'opus-4-6', 'opus-4-5'], 5, 25, 0.5],
    [['opus-4-1', 'opus-4'], 15, 75, 1.5],
    [['sonnet-5-6', 'sonnet-5-5'], 2, 10, 0.1],
    [['sonnet-5'], 2, 10, 0.2],
    [['sonnet-4-6', 'sonnet-4-5', 'sonnet-4'], 3, 15, 0.3],
    [['haiku-4-5'], 1, 5, 0.1],
  ];
  const has = (model, name) => new RegExp('(^|[^a-z0-9])' + name + '(?=$|-\\d{8}|-latest|-v\\d|[@:\\[])').test(model);

  function priceFor(model, promptTokens) {
    const id = String(model || '').toLowerCase();
    let input, output, cacheRead;
    if (has(id, 'haiku-5-5')) {
      [input, output, cacheRead] = promptTokens > 100000 ? [0.5, 2.5, 0.05] : [0.1, 0.5, 0.01];
    } else {
      const row = TABLE.find(([names]) => names.some((n) => has(id, n)));
      if (!row) return null;
      [, input, output, cacheRead] = row;
    }
    return { input, output, cacheRead, cacheWrite5m: input * 1.25, cacheWrite1h: input * 2 };
  }

  // usage(응답의 사용량)를 줄별 금액으로 나눈다. 가격을 모르면 금액은 전부 null.
  function costOf(model, usage) {
    const read = usage.cache_read_input_tokens || 0;
    const write = usage.cache_creation_input_tokens || 0;
    const uncached = usage.input_tokens || 0;
    const out = usage.output_tokens || 0;
    const p = priceFor(model, read + write + uncached);
    const write1h = Math.min(write, usage.cache_creation?.ephemeral_1h_input_tokens || 0);
    const row = (tokens, price, cost) => ({ tokens, price: p ? price : null, cost: p ? cost / 1e6 : null });
    const writeCost = p ? (write - write1h) * p.cacheWrite5m + write1h * p.cacheWrite1h : 0;
    const rows = {
      cacheRead: row(read, p?.cacheRead, read * p?.cacheRead),
      cacheWrite: row(write, write ? writeCost / write : p?.cacheWrite5m, writeCost),
      uncached: row(uncached, p?.input, uncached * p?.input),
      output: row(out, p?.output, out * p?.output),
    };
    const total = p ? Object.values(rows).reduce((sum, r) => sum + r.cost, 0) : null;
    return { rows, total };
  }

  const api = { PRICING_DATE, priceFor, costOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.pricing = api;
})(this);
