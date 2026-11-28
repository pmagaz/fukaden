import { AI_ENGINE_VERSION } from '@card-game/ai';
import { ENGINE_VERSION } from '@card-game/engine';

export function describeSimulator(): string {
  return `simulate: not implemented (engine ${ENGINE_VERSION}, ai ${AI_ENGINE_VERSION})`;
}
