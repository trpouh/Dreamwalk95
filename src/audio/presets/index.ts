import type { PresetFactory } from '../engine';
import { vaporwave, CLOUD_KEYS_OPTIONS, MENU_OPTIONS } from './vaporwave';
import { darkAmbient } from './darkAmbient';
import { afterlife } from './afterlife';
import { lostWater } from './lostWater';
import { rooftop } from './rooftop';
import { aeroGardens } from './aeroGardens';
import { longBaseline } from './longBaseline';
import { winterStation } from './winterStation';
import { hollow } from './hollow';
import { readingRoom } from './readingRoom';
import { clearing } from './clearing';
import { heliumCity } from './heliumCity';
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
 * Soundtrack presets by id. A scene names its preset in `GameScene.music`.
 * To add one: write a factory `(engine, channel) => Piece` (usually a class
 * extending PieceBase, or a new options object for `vaporwave(...)`) and
 * register it here.
 */
export const PRESETS: Record<string, PresetFactory> = {
  menu: vaporwave(MENU_OPTIONS),
  cloudKeys: vaporwave(CLOUD_KEYS_OPTIONS),
  afterlife,
  lostWater,
  darkAmbient,
  rooftop,
  aeroGardens,
  longBaseline,
  winterStation,
  hollow,
  readingRoom,
  clearing,
  heliumCity,
  steeples,
  amber,
  moons,
  ferry,
  drowned,
  spillway,
  olympus,
  rain,
  woodpecker,
  waiting,
  pearls,
};
