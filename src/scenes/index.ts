import type { SceneDef } from './types';
import { graveyard } from './graveyard';
import { cloudKeys } from './cloudkeys';
import { afterlife } from './afterlife';
import { lostWater } from './lostwater';
import { rooftop } from './rooftop';
import { aeroGardens } from './aero';
import { antenna } from './antenna';
import { horns } from './horns';
import { readingRoom } from './reading';
import { hollow } from './hollow';
import { clearing } from './clearing';
import { helium } from './helium';
import { steeples } from './steeples';
import { amber } from './amber';
import { moons } from './moons';
import { ferry } from './ferry';
import { drowned } from './drowned';
import { spillway } from './spillway';
import { olympus } from './olympus';
import { rain } from './rain';
import { woodpecker } from './woodpecker';
import { waiting } from './waiting';
import { pearls } from './pearls';

/**
 * Scene registry. To add a scene, write a module under scenes/<name>/ that
 * exports a SceneDef, then add it to this list — the menu, its live
 * preview and soundtrack switching pick it up automatically.
 */
export const SCENES: SceneDef[] = [rooftop, afterlife, lostWater, graveyard, cloudKeys, aeroGardens, antenna, horns, hollow, clearing, readingRoom, helium, steeples, amber, moons, ferry, drowned, spillway, olympus, rain, woodpecker, waiting, pearls];
