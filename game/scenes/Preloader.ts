import { Scene } from "phaser";

export class Preloader extends Scene {
  constructor() {
    super("Preloader");
  }

  init() {
    // IMPORTANT: Ensure Phaser scene background is completely transparent
    this.cameras.main.setBackgroundColor("rgba(0, 0, 0, 0)");
  }

  preload() {
    // Set background completely transparent immediately
    this.cameras.main.setBackgroundColor("rgba(0, 0, 0, 0)");
    // All asset loading is now handled by MainMenu
  }

  create() {
    // Immediately transition to MainMenu
    this.scene.start("MainMenu");
  }
}
