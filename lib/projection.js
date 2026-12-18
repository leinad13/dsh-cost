/**
 * Durable `sessionCost` projection: provider-reported token usage folded with
 * the model that served each attempt and the request time that selects the
 * peak or off-peak list price. The fold mirrors token-meter's replacement
 * rules so a streamed usage sample superseded by the final message in one step
 * cannot be charged twice, and an in-step retry starts a new attempt.
 */

import { priceUsage } from './pricing.js'

/** Tiny runtime schemas matching the projection contract's `.parse` use. */
function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isCount(value) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function parseCost(value) {
  if (!isObject(value)
    || value.currency !== 'USD'
    || !isCount(value.costNanoUsd)
    || !isCount(value.pricedTokens)
    || !isCount(value.unpricedTokens)) {
    throw new TypeError('sessionCost: invalid cost view')
  }
  return {
    currency: 'USD',
    costNanoUsd: value.costNanoUsd,
    pricedTokens: value.pricedTokens,
    unpricedTokens: value.unpricedTokens,
  }
}

function parseRoute(value) {
  if (value === null) return null
  if (!isObject(value) || typeof value.provider !== 'string' || typeof value.model !== 'string') {
    throw new TypeError('sessionCost: invalid route')
  }
  return { provider: value.provider, model: value.model }
}

function parseLast(value) {
  if (value === null) return null
  if (!isObject(value)
    || !isCount(value.turn)
    || !isCount(value.step)
    || !isCount(value.costNanoUsd)
    || !isCount(value.pricedTokens)
    || !isCount(value.unpricedTokens)) {
    throw new TypeError('sessionCost: invalid last settlement')
  }
  return {
    turn: value.turn,
    step: value.step,
    costNanoUsd: value.costNanoUsd,
    pricedTokens: value.pricedTokens,
    unpricedTokens: value.unpricedTokens,
  }
}

function parseRequestAt(value) {
  if (value === null) return null
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError('sessionCost: invalid request time')
  }
  return value
}

const sessionCostViewSchema = {
  parse(value) {
    return parseCost(value)
  },
}

const sessionCostStateSchema = {
  parse(value) {
    if (!isObject(value)) throw new TypeError('sessionCost: invalid state')
    return {
      cost: parseCost(value.cost),
      route: parseRoute(value.route),
      last: parseLast(value.last),
      requestAt: parseRequestAt(value.requestAt),
    }
  },
}

function emptyCost() {
  return { currency: 'USD', costNanoUsd: 0, pricedTokens: 0, unpricedTokens: 0 }
}

function sameRoute(left, right) {
  if (left === right) return true
  if (left === null || right === null) return false
  return left.provider === right.provider && left.model === right.model
}

/**
 * Normalize a route pair from request metadata.
 * @param provider - provider id.
 * @param model - model id.
 * @returns route pair when both are non-empty strings, otherwise null.
 */
function routePair(provider, model) {
  return typeof provider === 'string' && provider.length > 0
    && typeof model === 'string' && model.length > 0
    ? { provider, model }
    : null
}

function routeFromEvent(event, state) {
  if (event.type === 'request/context') {
    return routePair(event.data?.provider, event.data?.model) ?? state.route
  }
  if (event.type === 'request/header') {
    const config = event.data?.header?.config
    return routePair(config?.provider, config?.model) ?? state.route
  }
  return state.route
}

/** The last usage sample carried by a stream, matching token-meter's extraction. */
function usageFromStream(stream) {
  if (!Array.isArray(stream)) return null
  for (let index = stream.length - 1; index >= 0; index -= 1) {
    const record = stream[index]
    if (record?.type === 'chunk'
      && record.chunk?.type === 'usage'
      && isObject(record.chunk.usage)) {
      return record.chunk.usage
    }
  }
  return null
}

/** The usage one durable assistant settlement reports for its attempt, if any. */
function usageOf(event) {
  if (isObject(event.data?.usage)) return event.data.usage
  return usageFromStream(event.data?.stream)
}

function assistantRoute(event, state) {
  if (event.type === 'assistant/message') {
    const source = event.data?.message?.source
    if (source?.kind === 'model') {
      return routePair(source.provider, source.model) ?? state.route
    }
  }
  return state.route
}

function eventTime(event) {
  return typeof event.time === 'number' && Number.isFinite(event.time) && event.time >= 0
    ? event.time
    : null
}

function sameCost(left, right) {
  return left.costNanoUsd === right.costNanoUsd
    && left.pricedTokens === right.pricedTokens
    && left.unpricedTokens === right.unpricedTokens
}

function sameLast(left, right) {
  if (left === right) return true
  if (left === null || right === null) return false
  return left.turn === right.turn
    && left.step === right.step
    && sameCost(left, right)
}

function applyAssistantCost(state, event) {
  const usage = usageOf(event)
  if (usage === null) return state
  const turn = event.data?.turn
  const step = event.data?.step
  if (!isCount(turn) || !isCount(step)) return state
  const route = assistantRoute(event, state)
  // The official billing period is fixed when the provider receives the
  // request, not when its response settles. The step and request metadata
  // record that earlier instant; fall back to the settlement time only when
  // a log has no such marker.
  const priced = priceUsage(route?.model, state.requestAt ?? event.time, usage)
  if (priced === null) return state

  const previous = state.last !== null
    && state.last.turn === turn
    && state.last.step === step
    ? state.last
    : null
  const next = {
    turn,
    step,
    costNanoUsd: priced.costNanoUsd,
    pricedTokens: priced.pricedTokens,
    unpricedTokens: priced.unpricedTokens,
  }

  const previousCost = previous ?? {
    costNanoUsd: 0,
    pricedTokens: 0,
    unpricedTokens: 0,
  }
  const cost = {
    currency: 'USD',
    costNanoUsd: state.cost.costNanoUsd - previousCost.costNanoUsd + next.costNanoUsd,
    pricedTokens: state.cost.pricedTokens - previousCost.pricedTokens + next.pricedTokens,
    unpricedTokens: state.cost.unpricedTokens - previousCost.unpricedTokens + next.unpricedTokens,
  }
  if (!sameCost(state.cost, cost) && (
    !isCount(cost.costNanoUsd)
    || !isCount(cost.pricedTokens)
    || !isCount(cost.unpricedTokens)
  )) {
    // A malformed sample must not poison the persisted projection state.
    return state
  }
  if (sameCost(state.cost, cost) && sameLast(state.last, next)) return state
  return {
    ...state,
    cost: sameCost(state.cost, cost) ? state.cost : cost,
    last: next,
  }
}

/**
 * Projection definition registered as `sessionCost`.
 */
export const sessionCostProjectionDefinition = {
  key: 'sessionCost',
  // Version 2 adds `requestAt`, which switches peak selection from response
  // settlement time to the time the request was dispatched.
  stateVersion: 2,
  stateSchema: sessionCostStateSchema,
  init: () => ({
    cost: emptyCost(),
    route: null,
    last: null,
    requestAt: null,
  }),
  apply: (state, event) => {
    switch (event.type) {
      case 'request/context':
      case 'request/header': {
        const route = routeFromEvent(event, state)
        const requestAt = eventTime(event) ?? state.requestAt
        return sameRoute(state.route, route) && state.requestAt === requestAt
          ? state
          : { ...state, route, requestAt }
      }
      case 'llm/retry-started': {
        const requestAt = eventTime(event) ?? state.requestAt
        const matches = state.last !== null
          && state.last.turn === event.data?.turn
          && state.last.step === event.data?.step
        if (!matches && state.requestAt === requestAt) return state
        return {
          ...state,
          last: matches ? null : state.last,
          requestAt,
        }
      }
      case 'step/start': {
        const requestAt = eventTime(event) ?? state.requestAt
        return state.requestAt === requestAt ? state : { ...state, requestAt }
      }
      case 'assistant/message':
      case 'assistant/attempt':
        return applyAssistantCost(state, event)
      default:
        return state
    }
  },
  wire: {
    viewSchema: sessionCostViewSchema,
    view: (state) => state.cost,
  },
}
