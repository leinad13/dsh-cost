/**
 * DeepSeek list prices for token usage, in USD.
 *
 * Rates are stored as nanoUSD per token (1 token at $0.003 per million tokens
 * costs 3 nanoUSD). Integer arithmetic keeps a session total exact until the
 * Client formats it. The rates below are DeepSeek's published list prices for
 * `deepseek-flash` and `deepseek-v4-pro` captured on 2026-12-17:
 * https://api-docs.deepseek.com/quick_start/pricing/
 */

const FLASH = {
  off: { hit: 3, miss: 150, output: 600 },
  peak: { hit: 6, miss: 300, output: 1200 },
}

const PRO = {
  off: { hit: 22, miss: 660, output: 1980 },
  peak: { hit: 44, miss: 1320, output: 3960 },
}

/**
 * Model aliases from the published DeepSeek catalog. Longer names come first
 * so `deepseek-v4-flash-vision-exp` is not mistaken for a shorter match.
 */
const MODEL_PRICES = [
  { match: 'deepseek-v4-pro', price: PRO },
  { match: 'deepseek-v4-flash-vision-exp', price: FLASH },
  { match: 'deepseek-v4-flash', price: FLASH },
  { match: 'deepseek-flash', price: FLASH },
]

/** Peak hours are expressed in Beijing time, Monday through Friday excluding public holidays. */
const PEAK_WINDOWS = [
  [9, 12],
  [14, 18],
]

/** Chinese public holidays (Beijing dates) announced for 2026 and 2027. */
const HOLIDAYS = new Set([
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
  '2027-01-01', '2027-01-02', '2027-01-03',
  '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09',
  '2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13',
  '2027-04-03', '2027-04-04', '2027-04-05',
  '2027-05-01', '2027-05-02', '2027-05-03', '2027-05-04', '2027-05-05',
  '2027-06-09',
  '2027-09-15',
  '2027-10-01', '2027-10-02', '2027-10-03', '2027-10-04',
  '2027-10-05', '2027-10-06', '2027-10-07',
])

/** Read a non-negative integer token count, ignoring malformed provider values. */
function tokenCount(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return 0
  const count = Math.trunc(value)
  return Number.isSafeInteger(count) ? count : 0
}

/**
 * Normalize one provider usage record into the disjoint billing buckets.
 * @param usage - provider-reported token usage.
 * @returns normalized buckets, or null when no usage object is present.
 */
export function tokenBuckets(usage) {
  if (usage === null || typeof usage !== 'object' || Array.isArray(usage)) return null
  const uncachedInput = tokenCount(usage.inputTokens)
  const cacheRead = tokenCount(usage.cacheReadTokens)
  const cacheWrite = tokenCount(usage.cacheWriteTokens)
  const output = tokenCount(usage.outputTokens)
  return {
    uncachedInput,
    cacheRead,
    cacheWrite,
    output,
    total: uncachedInput + cacheRead + cacheWrite + output,
  }
}

/**
 * Resolve the list price for one model id.
 * @param model - provider model id.
 * @returns off-peak and peak rates, or null when no built-in price matches.
 */
export function priceForModel(model) {
  if (typeof model !== 'string' || model.length === 0) return null
  const normalized = model.trim().toLowerCase()
  for (const entry of MODEL_PRICES) {
    if (normalized.includes(entry.match)) return entry.price
  }
  return null
}

/**
 * Whether one request time falls in DeepSeek's peak billing window.
 * @param timeMs - request event time in epoch milliseconds.
 * @returns true during the Beijing weekday peak windows, false otherwise.
 */
export function isPeakTime(timeMs) {
  if (typeof timeMs !== 'number' || !Number.isFinite(timeMs)) return false
  // Shift to Beijing time and read it as if it were UTC.
  const beijing = new Date(timeMs + 8 * 60 * 60 * 1000)
  const weekday = beijing.getUTCDay()
  if (weekday === 0 || weekday === 6) return false
  if (HOLIDAYS.has(beijing.toISOString().slice(0, 10))) return false
  const hour = beijing.getUTCHours()
  return PEAK_WINDOWS.some(([start, end]) => hour >= start && hour < end)
}

/**
 * Price one provider usage record for its request model and time.
 * @param model - model id serving the request.
 * @param timeMs - request event time in epoch milliseconds.
 * @param usage - provider-reported token usage.
 * @returns integer nanoUSD and token coverage; null without a usage object.
 */
export function priceUsage(model, timeMs, usage) {
  const buckets = tokenBuckets(usage)
  if (buckets === null) return null
  const prices = priceForModel(model)
  // A model without a built-in price stays visible as unpriced tokens rather
  // than being quietly converted at another model's rate.
  if (prices === null) {
    return { costNanoUsd: 0, pricedTokens: 0, unpricedTokens: buckets.total }
  }
  const rate = isPeakTime(timeMs) ? prices.peak : prices.off
  const costNanoUsd = buckets.uncachedInput * rate.miss
    + buckets.cacheRead * rate.hit
    // DeepSeek publishes no separate cache-write price; cache writes are input
    // that missed the cache, so they follow the cache-miss rate.
    + buckets.cacheWrite * rate.miss
    + buckets.output * rate.output
  return { costNanoUsd, pricedTokens: buckets.total, unpricedTokens: 0 }
}
