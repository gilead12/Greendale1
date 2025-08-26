import GridEngine from "grid-engine";
import * as Phaser from "phaser";

export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 720;

export default (scenes: Phaser.Types.Scenes.SceneType[]): Phaser.Types.Core.GameConfig => ({
  type: Phaser.AUTO,
  width: typeof window !== "undefined" ? window.innerWidth : SCREEN_WIDTH,
  height: typeof window !== "undefined" ? window.innerHeight : SCREEN_HEIGHT,
  pixelArt: true,
  antialias: false,
  parent: "game-container",
  backgroundColor: "rgba(0, 0, 0, 0)",
  transparent: true,
  fps: {
    target: 60,
    forceSetTimeOut: true,
  },
  render: {
    powerPreference: "high-performance",
    antialias: false,
    roundPixels: true,
    transparent: true,
    pixelArt: true,
  },
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: "100%",
    height: "100%",
    min: {
      width: 320,
      height: 480,
    },
    max: {
      width: 1920,
      height: 1080,
    },
    // Enhanced responsive scaling
    responsive: true,
    // Maintain aspect ratio
    autoRound: true,
    // Handle orientation changes
    orientation: Phaser.Scale.LANDSCAPE,
  },
  plugins: {
    scene: [
      {
        key: "gridEngine",
        plugin: GridEngine,
        mapping: "gridEngine",
      },
    ],
  },
  scene: scenes,
  input: {
    mouse: {
      preventDefaultWheel: true,
    },
    touch: {
      capture: true,
      target: window,
    },
    activePointers: 3,
  },
});
