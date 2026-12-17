import type { SceneDef } from './types';
import { graveyard } from './graveyard';
import { cloudKeys } from './cloudkeys';
import { afterlife } from './afterlife';
import { lostWater } from './lostwater';
import { rooftop } from './rooftop';

/**
 * Scene registry. To add a scene, write a module under scenes/<name>/ that
 * exports a SceneDef, then add it to this list — the menu, its live
 * preview and soundtrack switching pick it up automatically.
 */
export const SCENES: SceneDef[] = [rooftop, afterlife, lostWater, graveyard, cloudKeys];
