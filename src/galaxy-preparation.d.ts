import type { GalaxyDescription, GalaxyField, ResolvedGalaxyOptions } from '../../salt-engine/engine/galaxy-field.js';

export interface GalaxyPreparationOptions extends ResolvedGalaxyOptions {
  workerFactory?: (() => Worker | null) | null;
  timeoutMs?: number;
}
export interface GalaxyPreparation {
  readonly pending: boolean;
  /** A superseded or aborted request resolves to null. */
  prepare(record: GalaxyDescription, options?: {signal?: AbortSignal}): Promise<GalaxyField | null>;
  cancel(): void;
  /** Release scratch storage and shut down the worker until the next request. */
  release(): void;
  dispose(): void;
}
export function createGalaxyPreparation(options?: GalaxyPreparationOptions): GalaxyPreparation;
