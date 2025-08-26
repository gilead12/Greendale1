import { EventBus } from "../EventBus";
import { Scene } from "phaser";

export default class AIPopupUI {
  private scene: Scene;
  private container!: Phaser.GameObjects.Container;
  private background!: Phaser.GameObjects.Graphics;
  private borderGraphics!: Phaser.GameObjects.Graphics;
  private decorativeElements!: Phaser.GameObjects.Graphics;
  private parchmentTexture!: Phaser.GameObjects.Graphics;
  private text!: Phaser.GameObjects.Text;
  private titleText!: Phaser.GameObjects.Text;
  private aiIcon!: Phaser.GameObjects.Sprite;
  private closeButton!: Phaser.GameObjects.Text;
  private hideTimer: Phaser.Time.TimerEvent | null = null;
  private decorativeCorners: Phaser.GameObjects.Graphics[] = [];

  constructor(scene: Scene) {
    this.scene = scene;

    // Check if AI icon texture exists, if not preload it
    if (!this.scene.textures.exists("ai-icon")) {
      this.preloadAIImage();
    } else {
      this.createPopup();
    }

    // Listen for popup trigger events
    EventBus.on("show-ai-popup", this.showPopup.bind(this));

    // Handle window resize
    this.scene.scale.on("resize", this.handleResize, this);
  }

  private preloadAIImage(): void {
    // Preload AI image - use the existing ai.png in assets folder
    this.scene.load.image("ai-icon", "assets/ai.png");
    this.scene.load.once("complete", () => {
      this.createPopup();
    });
    this.scene.load.start();
  }

  private createPopup(): void {
    // Create container for popup elements
    this.container = this.scene.add.container(0, 0);
    this.container.setDepth(1000); // Ensure it's above other elements
    this.container.setVisible(false);

    // Create background elements with medieval fantasy style
    this.background = this.scene.add.graphics();
    this.borderGraphics = this.scene.add.graphics();
    this.parchmentTexture = this.scene.add.graphics();
    this.decorativeElements = this.scene.add.graphics();

    // Draw the medieval-themed popup window
    this.drawMedievalBackground(320, 140);

    // Create AI icon with magical glow
    this.aiIcon = this.scene.add.sprite(45, 40, "ai-icon");
    this.aiIcon.setDisplaySize(45, 45);

    // Add a mystical pulsing animation to the AI icon
    this.scene.tweens.add({
      targets: this.aiIcon,
      scaleX: 1.15,
      scaleY: 1.15,
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });

    // Add magical glow effect around the AI icon
    const glowGraphics = this.scene.add.graphics();
    glowGraphics.fillStyle(0xdaa520, 0.3); // Golden magical glow
    glowGraphics.fillCircle(45, 40, 28);

    // Add second inner glow for magical effect
    const innerGlow = this.scene.add.graphics();
    innerGlow.fillStyle(0xfff8dc, 0.4); // Lighter inner glow
    innerGlow.fillCircle(45, 40, 18);

    // Create title text with medieval font styling
    this.titleText = this.scene.add.text(160, 27, "MYSTICAL WISDOM", {
      fontFamily: "PixelHeading, serif", // Use PixelHeading font for medieval look
      fontSize: "16px",
      color: "#DAA520", // Golden color for fantasy theme
      fontStyle: "bold",
      stroke: "#4A2511", // Dark brown outline
      strokeThickness: 2,
    });
    this.titleText.setOrigin(0.5, 0.5);

    // Add decorative separator line under title
    const separator = this.scene.add.graphics();
    separator.lineStyle(2, 0xdaa520, 0.8); // Golden line
    separator.beginPath();
    separator.moveTo(70, 47);
    separator.lineTo(250, 47);
    separator.strokePath();

    // Create decorative flourishes on separator line
    const leftFlourish = this.scene.add.graphics();
    leftFlourish.fillStyle(0xdaa520, 1); // Gold
    leftFlourish.fillCircle(70, 47, 3);
    leftFlourish.fillCircle(80, 47, 2);

    const rightFlourish = this.scene.add.graphics();
    rightFlourish.fillStyle(0xdaa520, 1); // Gold
    rightFlourish.fillCircle(250, 47, 3);
    rightFlourish.fillCircle(240, 47, 2);

    // Create main description text with medieval styling
    this.text = this.scene.add.text(175, 85, "", {
      fontFamily: "PixelGame, serif", // Use PixelGame font for medieval look
      fontSize: "14px",
      color: "#4A2511", // Dark brown for aged parchment look
      wordWrap: { width: 230 },
      align: "left",
      lineSpacing: 6,
    });
    this.text.setOrigin(0.5, 0.5);

    // Create medieval-styled close button
    this.closeButton = this.scene.add.text(305, 20, "✕", {
      fontFamily: "serif",
      fontSize: "16px",
      color: "#8B4513", // Saddle brown
      fontStyle: "bold",
    });
    this.closeButton.setOrigin(0.5, 0.5);
    this.closeButton.setInteractive({ useHandCursor: true }).on("pointerup", () => this.hide());

    // Add hover effect for close button
    this.closeButton.on("pointerover", () => {
      this.closeButton.setColor("#DAA520"); // Gold on hover
      this.closeButton.setScale(1.2);
    });
    this.closeButton.on("pointerout", () => {
      this.closeButton.setColor("#8B4513"); // Back to brown
      this.closeButton.setScale(1.0);
    });

    // Add all elements to container
    this.container.add([
      this.background,
      this.parchmentTexture,
      this.borderGraphics,
      this.decorativeElements,
      glowGraphics,
      innerGlow,
      separator,
      leftFlourish,
      rightFlourish,
      this.aiIcon,
      this.titleText,
      this.text,
      this.closeButton,
    ]);

    // Position the popup
    this.container.setPosition(this.scene.cameras.main.width - 340, this.scene.cameras.main.height - 160);

    // Make container fixed to camera
    this.container.setScrollFactor(0);
  }

  private drawMedievalBackground(width: number, height: number): void {
    // Clear previous graphics
    this.background.clear();
    this.borderGraphics.clear();
    this.parchmentTexture.clear();
    this.decorativeElements.clear();

    // Draw wooden background (dark oak)
    this.background.fillStyle(0x4a2511, 1.0); // Dark wood
    this.background.fillRoundedRect(0, 0, width, height, 8);

    // Draw inner wooden frame
    this.background.fillStyle(0x6b4226, 0.9); // Medium wood
    this.background.fillRoundedRect(6, 6, width - 12, height - 12, 6);

    // Add wood grain texture effect
    for (let i = 0; i < 12; i++) {
      this.background.lineStyle(1, 0x382613, 0.4); // Dark grain lines
      const yPos = 10 + i * 10;
      this.background.beginPath();
      this.background.moveTo(10, yPos);
      this.background.lineTo(width - 10, yPos + Math.sin(i * 0.5) * 4);
      this.background.strokePath();
    }

    // Draw parchment background for text
    this.parchmentTexture.fillStyle(0xf5f5dc, 0.85); // Beige parchment
    this.parchmentTexture.fillRoundedRect(15, 55, width - 30, height - 70, 5);

    // Add parchment texture effect
    for (let i = 0; i < 8; i++) {
      this.parchmentTexture.lineStyle(1, 0xd2b48c, 0.2); // Tan lines
      this.parchmentTexture.beginPath();
      this.parchmentTexture.moveTo(15, 60 + i * 10);
      this.parchmentTexture.lineTo(width - 15, 60 + i * 10);
      this.parchmentTexture.strokePath();
    }

    // Add decorative corners (ornate designs)
    this.addDecorativeCorner(10, 10); // Top left
    this.addDecorativeCorner(width - 10, 10, true); // Top right
    this.addDecorativeCorner(10, height - 10, false, true); // Bottom left
    this.addDecorativeCorner(width - 10, height - 10, true, true); // Bottom right

    // Add golden border
    this.borderGraphics.lineStyle(3, 0xdaa520, 0.8); // Golden border
    this.borderGraphics.strokeRoundedRect(3, 3, width - 6, height - 6, 8);

    // Add thin inner border
    this.borderGraphics.lineStyle(1, 0xffd700, 0.6); // Lighter gold
    this.borderGraphics.strokeRoundedRect(8, 8, width - 16, height - 16, 6);

    // Add decorative top centerpiece
    this.decorativeElements.fillStyle(0xdaa520, 0.9); // Gold
    this.decorativeElements.fillRect(width / 2 - 30, 2, 60, 6);
    this.decorativeElements.fillStyle(0xffd700, 0.7); // Lighter gold
    this.decorativeElements.fillRect(width / 2 - 25, 0, 50, 4);
  }

  private addDecorativeCorner(x: number, y: number, flipX: boolean = false, flipY: boolean = false): void {
    // Create decorative medieval corner embellishment
    const corner = this.scene.add.graphics();
    corner.fillStyle(0xdaa520, 0.9); // Gold

    // Draw ornate corner design
    const size = 15;
    const xDir = flipX ? -1 : 1;
    const yDir = flipY ? -1 : 1;

    // Main corner triangle
    corner.fillTriangle(x, y, x + size * xDir, y, x, y + size * yDir);

    // Decorative flourish
    corner.lineStyle(2, 0xdaa520, 0.8);
    corner.beginPath();
    corner.moveTo(x + 4 * xDir, y);
    corner.lineTo(x + 12 * xDir, y);
    corner.moveTo(x, y + 4 * yDir);
    corner.lineTo(x, y + 12 * yDir);
    corner.strokePath();

    // Center dot
    corner.fillStyle(0xffd700, 1); // Lighter gold
    corner.fillCircle(x + 4 * xDir, y + 4 * yDir, 2);

    this.decorativeCorners.push(corner);
    this.container.add(corner);
  }

  private showPopup(data: { itemId: string; content: string; duration: number }): void {
    // Make sure container is created
    if (!this.container) {
      this.createPopup();
    }

    // Update text content
    this.text.setText(data.content);

    // Show container with mystical fade-in animation
    this.container.setVisible(true);
    this.container.setAlpha(0);
    this.container.x = this.scene.cameras.main.width - 280; // Start slightly off position
    this.container.y = this.scene.cameras.main.height - 150; // Start slightly above final position

    // Add magical appearance animation
    this.scene.tweens.add({
      targets: this.container,
      alpha: { from: 0, to: 1 },
      x: this.scene.cameras.main.width - 340,
      y: this.scene.cameras.main.height - 160,
      duration: 500,
      ease: "Power2.easeOut",
    });

    // Clear existing timer
    if (this.hideTimer) {
      this.hideTimer.remove();
    }

    // Set auto-hide timer
    this.hideTimer = this.scene.time.delayedCall(data.duration, () => {
      this.hide();
    });
  }

  private hide(): void {
    if (!this.container) return;

    // Hide with magical fade-out animation
    this.scene.tweens.add({
      targets: this.container,
      alpha: 0,
      y: this.scene.cameras.main.height - 140,
      duration: 500,
      ease: "Power2.easeIn",
      onComplete: () => {
        this.container.setVisible(false);
        // Reset position for next show
        this.container.setPosition(this.scene.cameras.main.width - 340, this.scene.cameras.main.height - 160);
      },
    });

    // Clear timer
    if (this.hideTimer) {
      this.hideTimer.remove();
      this.hideTimer = null;
    }
  }

  private handleResize(): void {
    // Update position on screen resize
    if (this.container) {
      this.container.setPosition(this.scene.cameras.main.width - 340, this.scene.cameras.main.height - 160);
    }
  }

  public destroy(): void {
    // Clean up event listeners
    EventBus.off("show-ai-popup", this.showPopup);
    this.scene.scale.off("resize", this.handleResize, this);

    // Clean up timers
    if (this.hideTimer) {
      this.hideTimer.remove();
    }

    // Destroy container and all children if it exists
    if (this.container) {
      this.container.destroy();
    }

    // Clear decorative corners array
    this.decorativeCorners = [];
  }
}
