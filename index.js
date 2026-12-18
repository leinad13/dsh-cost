/** Host half: registers the durable `sessionCost` projection consumed by the Client pill. */
import { sessionCostProjectionDefinition } from './lib/projection.js'

/** Cordis plugin name. */
export const name = 'session-cost'

/** The projection registry owns the fold; without it there is nothing for this plugin to register. */
export const inject = ['sessionProjections']

/**
 * Register the session-wide cost fold on the plugin's own fiber, so unloading
 * the bundle removes the projection with it.
 * @param ctx - Host context carrying the session projection registry.
 * @returns after the registration is installed.
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register(sessionCostProjectionDefinition)
}
