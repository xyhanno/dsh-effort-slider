/**
 * dsh-effort-slider - host half.
 *
 * The whole plugin lives in the browser half (lib/client.js): the effort
 * slider is pure UI over the published conversation.input.right slot and
 * the modelDirectories service already provided by the official
 * dsh-client-ui-model-selection plugin. The host entry exists only to make
 * the bundle layer legitimate, exactly like the reference plugins do.
 */
export const name = "dsh-effort-slider";
export const inject = [];
export function apply() {}
