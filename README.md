# Session cost

![Session cost estimate shown beside the token-usage reading in the composer](assets/session-cost.png)

Shows an estimated USD cost for the whole session beside the token-usage reading in the DSH Web composer. It uses provider-reported token usage and DeepSeek list prices, including cache-hit/miss rates and peak/off-peak pricing, and follows the composer's Compact/Detailed statistics setting. When some or all tokens use unpriced models, it shows a lower bound or a dash.

This is a list-price estimate, not your account balance or invoice.

## Install

In DSH, open **Plugins → Add plugin** and enter:

```text
https://github.com/leinad13/dsh-cost
```

Requires DSH `^0.3.0-rc.3`. There are no npm dependencies and no build step. Confirm that **Session cost** is enabled, then reload the Web page if it was already open.
