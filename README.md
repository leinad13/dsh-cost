# Session cost

Shows an estimated cost for the current session in the composer's statistics row, directly after the token-usage reading.

## Install

Add this repository by its GitHub URL in DSH's **Plugins → Add plugin**:

```text
https://github.com/leinad13/dsh-cost
```

The repository root is the installable DSH Web bundle; no subfolder or Git path parameter is needed. You can also clone the repository and enter the absolute path of its root, or, in an agent session with the plugin manager, use `install_bundle` with either the GitHub URL or the root directory as its target.

The bundle requires DSH `^0.3.0-rc.3`. It has no npm dependencies and needs no build step. Confirm that the **Session cost** bundle is enabled; if the Web page was already open, reload it.

## What it shows

The pill sits beside the built-in usage pill under the composer and displays a USD reading such as `~$0.0641`. The leading tilde marks it as an estimate; hover the reading for the figure and its basis. The value covers the complete durable session, not just the loaded Chat window.

The reading follows Chat's performance-statistics preference. Detailed mode uses up to four decimals for sub-dollar costs, while Compact mode shortens the figure to cents where it can. Chat itself may show only its cache-hit rate instead of the token total in Compact mode. In both modes the cost stays a single compact reading; the same estimate and caveat are available to screen readers through its accessible label.

Costs come from provider-reported token usage in the session log:

- cache-hit input tokens use DeepSeek's cache-hit rate;
- cache-miss and cache-write input tokens use the cache-miss rate;
- output tokens include reasoning tokens, as reported by the provider.

The rate for each request is selected by when the request was dispatched, using the step start or latest request metadata. DeepSeek's peak windows are 9:00–12:00 and 14:00–18:00 Beijing time on weekdays, excluding Chinese public holidays; all other times are off-peak. The fold therefore keeps historical requests at their original peak or off-peak class.

## Pricing coverage

Built-in USD list prices cover the DeepSeek catalog:

| Model | Cache hit (off-peak / peak) | Cache miss (off-peak / peak) | Output (off-peak / peak) |
|---|---|---|---|
| `deepseek-flash` | $0.003 / $0.006 | $0.15 / $0.30 | $0.60 / $1.20 |
| `deepseek-v4-pro` | $0.022 / $0.044 | $0.66 / $1.32 | $1.98 / $3.96 |

The legacy Flash aliases `deepseek-v4-flash` and `deepseek-v4-flash-vision-exp` use the Flash row. Rates are per million tokens and reflect DeepSeek's pricing page on 2026-12-17. They are defined in `lib/pricing.js`.

Models without a built-in price are not silently charged at a DeepSeek rate. Their tokens are counted as unpriced. If other tokens are priced, the pill shows a floored lower bound (for example `≥$0.0640`); if no token could be priced, it shows `—`.

## Limitations

- The reading is a list-price estimate, not a bill. Account discounts, coupons, grants, rounding, taxes, and provider-side price changes are not reflected.
- Token pricing excludes per-use fees such as the standalone Search and Fetch APIs, file parsing or OCR, TTS, and ASR.
- Peak classification uses announced Chinese public holidays for 2026 and 2027. A future holiday not yet listed there is treated as an ordinary weekday.
- The provider's final bill can still differ because billing uses the server's receipt time; this estimate uses the recorded dispatch time.
- This plugin does not read or display the provider-reported actual charge; DeepSeek's API does not return one with token usage.
- Native `title` tooltips are not reachable on touch or by keyboard focus; the same estimate caveat is available in the pill's accessible label for screen readers.
- Only the Web Client has a display surface. There is no Chat-row decoration, terminal output, or model-facing tool.

## How it works

The Host half registers a `sessionCost` session projection over committed Session events. It follows token-meter's replacement rules for streamed and final usage in one step and for retries, folding each attempt's usage with its model and request timestamp. The Client reads that projection through the standard `useProjection` hook, contributes one entry to `conversation.composer.dock`, and reads Chat's performance-statistics preference through `configForms` to shorten the reading in Compact mode.

The plugin makes no network requests and changes no Session log or model input. Turning the bundle off removes both the projection and the pill.

## Files

| File | Role |
|---|---|
| `package.json` | Bundle manifest: DSH bundle and Client declarations, package exports, and the DSH compatibility range. |
| `cordis.patch.yml` | Inserts the `session-cost` Host row and points it at the package. |
| `index.js` | Host plugin entry; registers the projection. |
| `lib/projection.js` | Durable `sessionCost` fold, replacement handling, and runtime validation. |
| `lib/pricing.js` | DeepSeek model rates, token buckets, peak windows, and holiday calendar. |
| `client.js` | Client module: coin icon, USD formatting, dictionary, and composer-dock pill. |
| `locale/*.json` | Plugin Manager title and description. |
| `icon.svg` | Plugin Manager icon. |