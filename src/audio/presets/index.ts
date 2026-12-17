import type { PresetFactory } from '../engine';
import { vaporwave, AFTERLIFE_OPTIONS, CLOUD_KEYS_OPTIONS, LOST_WATER_OPTIONS, MENU_OPTIONS } from './vaporwave';
import { darkAmbient } from './darkAmbient';
import { rooftop } from './rooftop';

/**
 * Soundtrack presets by id. A scene names its preset in `GameScene.music`.
 * To add one: write a factory `(engine, channel) => Piece` (usually a class
 * extending PieceBase, or a new options object for `vaporwave(...)`) and
 * register it here.
 */
export const PRESETS: Record<string, PresetFactory> = {
  menu: vaporwave(MENU_OPTIONS),
  cloudKeys: vaporwave(CLOUD_KEYS_OPTIONS),
  afterlife: vaporwave(AFTERLIFE_OPTIONS),
  lostWater: vaporwave(LOST_WATER_OPTIONS),
  darkAmbient,
  rooftop,
};
