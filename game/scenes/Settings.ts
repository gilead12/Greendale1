
import { GameObjects, Scene } from "phaser";

export class Settings extends Scene {
  private background!: GameObjects.Image;
  private title!: GameObjects.Text;
  private volumeText!: GameObjects.Text;
  private volumeSlider!: GameObjects.Rectangle;
  private volumeButton!: GameObjects.Rectangle;
  private backButton!: GameObjects.Text;
  private volume = 0.7; // Default to master volume

  constructor() {
    super("Settings");
  }

  create() {
    // No background needed here - using animated HTML background
    // The background is now handled by CSS/HTML for animation support

    // Initialize volume (sound manager removed)
    this.volume = 0.7;

    // Title
    this.title = this.add
      .text(512, 150, "Settings", {
        fontFamily: "Arial Black",
        fontSize: 48,
        color: "#ffffff",
      })
      .setOrigin(0.5);

    this.createVolumeControl();

    // Back button
    this.backButton = this.add
      .text(100, 500, "← Back", {
        fontFamily: "Arial Black",
        fontSize: 32,
        color: "#ffffff",
      })
      .setInteractive()
      .on("pointerdown", () => {
        this.scene.start("MainMenu");
      });
  }

  private createVolumeControl() {
    this.volumeText = this.add
      .text(512, 250, "Volume", {
        fontFamily: "Arial Black",
        fontSize: 32,
        color: "#ffffff",
      })
      .setOrigin(0.5);

    // Slider background
    this.volumeSlider = this.add.rectangle(512, 300, 200, 20, 0x666666);
    this.volumeSlider.setInteractive();

    // Slider button
    this.volumeButton = this.add.rectangle(512 + (this.volume - 0.5) * 200, 300, 30, 40, 0x48ff00);
    this.volumeButton.setInteractive({ draggable: true });

    this.volumeButton.on("drag", (pointer: Phaser.Input.Pointer, dragX: number) => {
      const minX = this.volumeSlider.x - this.volumeSlider.width / 2;
      const maxX = this.volumeSlider.x + this.volumeSlider.width / 2;
      this.volumeButton.x = Phaser.Math.Clamp(dragX, minX, maxX);
      this.volume = (this.volumeButton.x - minX) / (maxX - minX);

      // Volume updated (sound manager removed)
    });
  }
}
