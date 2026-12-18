window.__ModuleLoader__.load({
  id: '@local/dsh-session-cost',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'sessionCost'

    /** Dictionaries stay small because the pill only exposes a formatted amount. */
    const zh = {
      'cost.atLeast': '≥{amount}',
      'cost.aria': '预估本会话费用：{amount}。按 DeepSeek 价目估算，不是账单。',
      'cost.ariaAtLeast': '预估本会话费用至少为 {amount}；部分 token 未计价。按 DeepSeek 价目估算，不是账单。',
      'cost.ariaUnavailable': '本会话费用不可用：本会话使用的模型没有内置价目。',
      'cost.title': '预估本会话费用：{amount}。按提供方上报的 token 用量与 DeepSeek 价目估算，已区分高峰与空闲时段。这不是账单。',
      'cost.titleAtLeast': '预估本会话费用：至少 {amount}。有 {tokens} 因模型没有内置价目而未计入。DeepSeek 价目已区分高峰与空闲时段；这不是账单。',
      'cost.titleUnavailable': '本会话费用不可用：本会话使用的模型没有内置价目。',
      'cost.estimate': '约 {amount}',
      'cost.tokens': '{tokens} 个 token',
    }

    const en = {
      'cost.atLeast': '≥{amount}',
      'cost.aria': 'Estimated session cost: {amount}. Uses DeepSeek list prices; not an invoice.',
      'cost.ariaAtLeast': 'Estimated session cost is at least {amount}; some tokens are unpriced. Uses DeepSeek list prices; not an invoice.',
      'cost.ariaUnavailable': 'Session cost is unavailable because the models used have no built-in price.',
      'cost.title': 'Estimated session cost: {amount}. Uses provider-reported token usage and DeepSeek list prices, including peak and off-peak rates. This is not an invoice.',
      'cost.titleAtLeast': 'Estimated session cost: at least {amount}. {tokens} are not included because their model has no built-in price. DeepSeek list prices include peak and off-peak rates; this is not an invoice.',
      'cost.titleUnavailable': 'Session cost is unavailable: no built-in list price exists for the models used in this session.',
      'cost.estimate': '~{amount}',
      'cost.tokens': '{tokens} tokens',
    }

    const STYLE = `
.dsh-session-cost-anchor {
  display: inline-flex;
  min-width: 0;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
}
.dsh-session-cost-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  padding: 1px 8px;
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsh-session-cost-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.dsh-session-cost-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-session-cost-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`

    function CoinIcon() {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 14,
        height: 14,
        fill: 'none',
        'aria-hidden': true,
      },
      h('circle', { cx: 8, cy: 8, r: 6.7, stroke: 'currentColor', strokeWidth: 1.2 }),
      h('path', {
        d: 'M8 4.1v7.8M10.7 5.7c-.5-.5-1.4-.9-2.4-.9-1.5 0-2.6.7-2.6 1.8 0 1.1.9 1.5 2.5 1.9 2.1.5 2.7 1.2 2.7 2.1 0 1.1-1.2 1.9-2.9 1.9-1 0-1.9-.3-2.5-.9',
        stroke: 'currentColor',
        strokeWidth: 1.15,
        strokeLinecap: 'round',
      }))
    }

    function decimalsFor(usd, compact) {
      if (usd >= 1) return 2
      if (compact) return usd >= 0.01 ? 2 : usd >= 0.0001 ? 4 : 6
      return usd >= 0.0001 ? 4 : 6
    }

    function formatPill(nanoUsd, compact, lowerBound) {
      const usd = nanoUsd / 1e9
      if (usd <= 0) return '$0.00'
      let digits = decimalsFor(usd, compact)
      let factor = 10 ** digits
      let value = (lowerBound ? Math.floor : Math.round)(usd * factor) / factor
      if (value === 0) {
        digits = 9
        factor = 10 ** digits
        value = (lowerBound ? Math.floor : Math.round)(usd * factor) / factor
      }
      return `$${value.toLocaleString('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })}`
    }

    function formatExact(nanoUsd) {
      const usd = nanoUsd / 1e9
      return `$${usd.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 9,
      })}`
    }

    function formatCount(value) {
      return value.toLocaleString('en-US')
    }

    function SessionCostPill({ useProjection, useSessionCostDisplayMode, t }) {
      const cost = useProjection('sessionCost')
      const compact = useSessionCostDisplayMode(mode => mode) === 'compact'
      if (cost === undefined
        || (cost.pricedTokens === 0 && cost.unpricedTokens === 0)) return null

      if (cost.pricedTokens === 0) {
        const label = t('cost.ariaUnavailable')
        return h('span', {
          className: 'dsh-session-cost-anchor',
          'data-composer-stat': 'session-cost',
          'data-session-cost': 'unavailable',
          title: t('cost.titleUnavailable'),
        },
        h('span', { className: 'dsh-session-cost-sr' }, label),
        h('span', { className: 'dsh-session-cost-pill', 'aria-hidden': true },
          h(CoinIcon),
          h('span', { className: 'dsh-session-cost-label' }, '—')))
      }

      const exact = formatExact(cost.costNanoUsd)
      const partial = cost.unpricedTokens > 0
      const amount = formatPill(cost.costNanoUsd, compact, partial)
      const visible = partial
        ? t('cost.atLeast', { amount })
        : t('cost.estimate', { amount })
      const label = partial
        ? t('cost.ariaAtLeast', { amount: exact })
        : t('cost.aria', { amount: exact })
      const title = partial
        ? t('cost.titleAtLeast', {
          amount: exact,
          tokens: t('cost.tokens', { tokens: formatCount(cost.unpricedTokens) }),
        })
        : t('cost.title', { amount: exact })

      return h('span', {
        className: 'dsh-session-cost-anchor',
        'data-composer-stat': 'session-cost',
        'data-session-cost': partial ? 'partial' : 'estimate',
        title,
      },
      h('span', { className: 'dsh-session-cost-sr' }, label),
      h('span', { className: 'dsh-session-cost-pill', 'aria-hidden': true },
        h(CoinIcon),
        h('span', { className: 'dsh-session-cost-label' }, visible)))
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const chatSettings = ctx.configForms.get('ui-chat')
        const sessionCostDisplayMode = {
          getSnapshot: () => chatSettings.getSnapshot().value?.performanceUsage === 'compact'
            ? 'compact'
            : 'detailed',
          subscribe: listener => chatSettings.subscribe(listener),
        }
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-cost: dictionaries')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshSessionCost = ''
          style.textContent = STYLE
          document.head.appendChild(style)
          return () => { style.remove() }
        }, 'session-cost: styles')
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'session-cost',
          order: 2,
          locale: NS,
          inject: () => ({ hooks: { sessionCostDisplayMode } }),
        }, SessionCostPill))
      },
    }
  },
})
