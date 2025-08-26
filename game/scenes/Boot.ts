import { EventBus } from "../EventBus";
import { Scene } from "phaser";

export class Boot extends Scene {
  private bootText!: Phaser.GameObjects.Text;
  private progressBar!: Phaser.GameObjects.Graphics;
  private progressBox!: Phaser.GameObjects.Graphics;
  private logo!: Phaser.GameObjects.Image;
  private currentProgress = 0;
  private isLoading = false;

  constructor() {
    super({ key: "Boot" });
  }

  preload() {
    // Load logo image
    this.load.image("logo", "/logo.png");
    
    // Start with completely transparent background
    this.cameras.main.setBackgroundColor("rgba(0, 0, 0, 0)");

    // Create interface immediately - no delay
    this.isLoading = true;
    this.createBootInterface();
    this.startBootSequence();
  }

  create() {
    // Boot sequence will handle the transition to Preloader
  }

  private createBootInterface(): void {
    if (!this.isLoading) return;

    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Set transparent background to let HTML background show through
    this.cameras.main.setBackgroundColor("rgba(0, 0, 0, 0)");

    // Add subtle black overlay for better text readability (matching CSS overlay)
    const subtleOverlay = this.add.graphics();
    subtleOverlay.setDepth(0);
    subtleOverlay.fillStyle(0x000000, 0.15); // Very subtle overlay to match CSS
    subtleOverlay.fillRect(0, 0, this.scale.width, this.scale.height);

    // Add slight vignette effect from edges for focus
    const vignette = this.add.graphics();
    vignette.setDepth(1);
    const vignetteRadius = Math.max(this.scale.width, this.scale.height) * 0.8;
    vignette.fillStyle(0x000000, 0.2);
    vignette.fillCircle(centerX, centerY, vignetteRadius);
    vignette.fillStyle(0x000000, 0.0); // Transparent center
    vignette.fillCircle(centerX, centerY, vignetteRadius * 0.7);

    // Add logo image
    this.logo = this.add.image(centerX, centerY - 80, "logo");
    this.logo.setOrigin(0.5, 0.5);
    this.logo.setDepth(10);
    this.logo.setScale(0.8); // Adjust scale as needed


    // Simple progress bar background
    this.progressBox = this.add.graphics();
    this.progressBox.setDepth(10);
    this.progressBox.fillStyle(0x2f1b14, 0.8);
    this.progressBox.fillRoundedRect(centerX - 150, centerY + 20, 300, 20, 6);
    this.progressBox.lineStyle(2, 0xd4af37, 1);
    this.progressBox.strokeRoundedRect(centerX - 150, centerY + 20, 300, 20, 6);

    // Progress bar fill
    this.progressBar = this.add.graphics();
    this.progressBar.setDepth(11);

    // Simple boot status text
    this.bootText = this.add.text(centerX, centerY + 60, "", {
      fontSize: "16px",
      color: "#D4AF37",
      fontFamily: "PixelGame",
    });
    this.bootText.setOrigin(0.5, 0.5);
    this.bootText.setDepth(10);
  }

  private startBootSequence(): void {
    // Simulate a smooth loading progress
    const loadingInterval = setInterval(() => {
      this.currentProgress += 0.1;
      if (this.currentProgress >= 1) {
        clearInterval(loadingInterval);
        this.completeBootSequence();
      } else {
        this.updateProgressBar(this.currentProgress);
      }
    }, 50);
  }

  private updateProgressBar(progress: number): void {
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Clear previous progress bar
    this.progressBar.clear();

    const barWidth = 280 * progress; // Full width minus padding

    // Simple progress fill
    this.progressBar.fillStyle(0x32cd32, 1);
    this.progressBar.fillRoundedRect(centerX - 140, centerY + 22, barWidth, 16, 4);
  }

  private completeBootSequence(): void {
    // Transition to Preloader for asset loading
    this.time.delayedCall(200, () => {
      this.scene.start("Preloader");
    });

    // Emit scene ready event
    EventBus.emit("current-scene-ready", { scene: this });
  }
}
