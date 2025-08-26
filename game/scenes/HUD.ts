import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "../config";
import Player from "../entities/Player";
import { Recipe } from "../managers/CraftingManager";
import InventoryManager, { HOTBAR_SIZE, HotbarIndex, PLAYER_INVENTORY } from "../managers/InventoryManager";

import { Item } from "../resources/Item";
import { Scene } from "phaser";
import {
  HotbarItemChangedEvent,
  InventoryUpdatedEvent,
  ItemPickedUpEvent,
  PlayerCreatedEvent,
} from "~~/game/EventTypes";

const SLOT_SIZE = 48;
const SLOT_PADDING = 7;

export class HUD extends Scene {
  // Health icons removed - no longer needed
  private player!: Player;

  // Hotbar elements
  private hotbarImage!: Phaser.GameObjects.Image;
  private hotbarItems: Phaser.GameObjects.Image[] = [];
  private selectedSlotIndicator!: Phaser.GameObjects.Rectangle;
  private inventoryManager?: InventoryManager;
  private currentOverlay?: Phaser.GameObjects.Container;
  private overlayType?: string;

  // Navigation icons
  private navIconsContainer?: Phaser.GameObjects.Container;
  private navIcons: Phaser.GameObjects.Container[] = [];

  // Optimized iframe system - preloaded iframes
  private preloadedIframes: Map<
    string,
    {
      container: HTMLDivElement;
      iframe: HTMLIFrameElement;
      overlay: Phaser.GameObjects.Container;
      isLoaded: boolean;
    }
  > = new Map();

  // Legacy iframe properties (for non-preloaded pages)
  private iframeContainer?: HTMLDivElement;
  private currentIframe?: HTMLIFrameElement;

  // Health display elements removed - no longer needed

  constructor() {
    super({ key: "HUD" });
  }

  init(data: { player: Player; inventoryManager?: InventoryManager } | undefined) {
    if (data?.player) {
      this.player = data.player;
    }
    if (data?.inventoryManager) {
      this.inventoryManager = data.inventoryManager;
    }
  }

  create() {
    // Initialize if player is already available
    if (this.player) {
      this.createHealthDisplay();
      this.createHotbar();
      this.setupInteractionFeedback();
      this.createNavigationIcons();
    } else {
      EventBus.once("player-created", this.handlePlayerCreated, this);
    }

    // Set up event listeners
    this.setupEventListeners();

    // Always create navigation icons and hotbar regardless of player status
    // This ensures UI elements are visible even if player creation is delayed
    if (!this.navIconsContainer) {
      this.createNavigationIcons();
    }
    if (this.hotbarItems.length === 0) {
      this.createHotbar();
    }

    // Let the game scene know HUD is ready
    EventBus.emit("current-scene-ready", { scene: this });
  }

  private setupEventListeners(): void {
    // Health changes event removed - no longer needed

    // Hotbar selection changes
    EventBus.on("hotbar-selection-changed", this.handleHotbarSelectionChanged.bind(this));

    // Hotbar item changes
    EventBus.on("hotbar-item-changed", this.handleHotbarItemChanged.bind(this));

    // Inventory updates
    EventBus.on("inventory-updated", this.handleInventoryUpdated.bind(this));

    // Listen for messages from iframe content to close overlays
    window.addEventListener("message", event => {
      if (event.data && event.data.type === "CLOSE_OVERLAY") {
        this.closeCurrentOverlay();
      } else if (event.data && event.data.type === "OPEN_INGAME_INVENTORY") {
        // Close the web overlay first, then open the in-game inventory
        this.closeCurrentOverlay();
        // Open the actual in-game inventory
        this.openInGameInventory();
      }
    });

    // Item picked up event
    EventBus.on("item-picked-up", this.handleItemPickedUp.bind(this));
  }

  private handlePlayerCreated(event: PlayerCreatedEvent): void {
    this.player = event.player;
    // Removed createHealthDisplay() - health is now handled by React PlayerBars component
    this.createHotbar();
    this.setupInteractionFeedback();
    this.createNavigationIcons();
  }

  // Health change handler removed - no longer needed

  private handleHotbarSelectionChanged(): void {
    if (this.selectedSlotIndicator) {
      this.updateHotbarSelection();
    }
  }

  private handleHotbarItemChanged(event: HotbarItemChangedEvent): void {
    this.updateHotbarItemAtIndex(event.slotIndex, event.item);
  }

  private handleInventoryUpdated(event: InventoryUpdatedEvent): void {
    if (event.inventoryId === PLAYER_INVENTORY) {
      // Ensure inventory manager is available before updating
      if (!this.inventoryManager) {
        this.inventoryManager = SystemManager.instance.inventoryManager;
      }

      if (this.inventoryManager) {
        this.updateHotbarItems();
      } else {
        // Retry after a short delay
        setTimeout(() => {
          this.inventoryManager = SystemManager.instance.inventoryManager;
          if (this.inventoryManager) {
            this.updateHotbarItems();
          }
        }, 100);
      }
    }
  }

  private handleItemPickedUp(event: ItemPickedUpEvent): void {
    // Disabled: Item pickup notifications removed per user request
    return;

    // ORIGINAL CODE (commented out):
    // if (!event.items || event.items.length === 0) return;
    //
    // // Create pickup notification for each item (or summarize if multiple)
    // const items = event.items;
    // if (items.length === 1) {
    //   this.showItemPickupNotification(items[0]);
    // } else {
    //   this.showMultiItemPickupNotification(items);
    // }
  }

  /**
   * Show a charming notification when a single item is picked up
   */
  private showItemPickupNotification(item: Item): void {
    const notificationX = this.scale.width - 20;
    const notificationY = this.scale.height - 150;

    // Create container for the notification
    const notification = this.add.container(notificationX, notificationY);
    notification.setScrollFactor(0);
    notification.setDepth(1200);

    // Background with staking modal style - darker brown gradient effect
    const bgBorder = this.add.rectangle(0, 0, 224, 64, 0x8b4513, 1.0); // Brown border (same as staking)
    const bgOuter = this.add.rectangle(0, 0, 220, 60, 0x1a0f0f, 0.95); // Dark brown outer (staking color)
    const bgInner = this.add.rectangle(0, 0, 210, 50, 0x2d1810, 0.9); // Medium brown inner (staking color)
    notification.add([bgBorder, bgOuter, bgInner]);

    // Add subtle pattern texture effect to match staking modal
    const patternGraphics = this.add.graphics();
    patternGraphics.lineStyle(1, 0x8b4513, 0.1);
    for (let i = 0; i < 8; i++) {
      patternGraphics.beginPath();
      patternGraphics.moveTo(-100 + i * 12, -25);
      patternGraphics.lineTo(-100 + i * 12 + 25, 25);
      patternGraphics.strokePath();
    }
    notification.add(patternGraphics);

    // Add sparkle decoration with staking-style gold
    const sparkle = this.add.text(-95, -12, "✨", {
      fontSize: "18px",
      color: "#FFD700", // Keep gold sparkle
    });
    sparkle.setOrigin(0.5, 0.5);
    notification.add(sparkle);

    // Item name text with enhanced styling to match staking modal
    const itemText = this.add.text(0, -8, `+${item.quantity} ${item.name}`, {
      fontSize: "15px",
      color: "#F4E4BC", // Warm beige text (similar to staking modal text)
      fontStyle: "bold",
      fontFamily: "serif",
      stroke: "#1a0f0f", // Dark brown stroke for depth
      strokeThickness: 1,
    });
    itemText.setOrigin(0.5, 0.5);
    notification.add(itemText);

    // Sub text with staking modal style
    const subText = this.add.text(0, 8, "Item Pickup!", {
      fontSize: "11px",
      color: "#D4AF37", // Golden color to match staking accents
      fontFamily: "serif",
      stroke: "#1a0f0f", // Dark stroke for readability
      strokeThickness: 0.5,
    });
    subText.setOrigin(0.5, 0.5);
    notification.add(subText);

    // Start off-screen and slide in
    notification.x = this.scale.width + 100;

    // Slide in animation
    this.tweens.add({
      targets: notification,
      x: notificationX,
      duration: 300,
      ease: "Back.easeOut",
      onComplete: () => {
        // Hold for a moment, then slide out
        this.time.delayedCall(2000, () => {
          this.tweens.add({
            targets: notification,
            x: this.scale.width + 100,
            alpha: 0,
            duration: 300,
            ease: "Power2.easeIn",
            onComplete: () => notification.destroy(),
          });
        });
      },
    });

    // Add gentle floating animation to sparkle
    this.tweens.add({
      targets: sparkle,
      y: sparkle.y - 3,
      duration: 1000,
      ease: "Sine.easeInOut",
      yoyo: true,
      repeat: 2,
    });

    // Sparkle rotation
    this.tweens.add({
      targets: sparkle,
      rotation: Math.PI * 2,
      duration: 1500,
      ease: "Linear",
    });
  }

  /**
   * Show notification for multiple items picked up at once
   */
  private showMultiItemPickupNotification(items: Item[]): void {
    const notificationX = this.scale.width - 20;
    const notificationY = this.scale.height - 150;

    // Create container for the notification
    const notification = this.add.container(notificationX, notificationY);
    notification.setScrollFactor(0);
    notification.setDepth(1200);

    // Background with medieval style
    const bgBorder = this.add.rectangle(0, 0, 224, 64, 0x8b4513, 1.0);
    const bg = this.add.rectangle(0, 0, 220, 60, 0x2f1b14, 0.9);
    notification.add([bgBorder, bg]);

    // Multiple sparkles for multiple items
    for (let i = 0; i < Math.min(items.length, 3); i++) {
      const sparkle = this.add.text(-90 + i * 15, -15, "✨", {
        fontSize: "14px",
        color: "#FFD700",
      });
      sparkle.setOrigin(0.5, 0.5);
      sparkle.setAlpha(0.8);
      notification.add(sparkle);

      // Staggered sparkle animations
      this.tweens.add({
        targets: sparkle,
        rotation: Math.PI * 2,
        duration: 1500 + i * 200,
        ease: "Linear",
      });
    }

    // Main text
    const mainText = this.add.text(0, -5, `+${items.length} Items Collected!`, {
      fontSize: "14px",
      color: "#D4AF37",
      fontStyle: "bold",
      fontFamily: "serif",
    });
    mainText.setOrigin(0.5, 0.5);
    notification.add(mainText);

    // Show first few item names
    const itemNames = items
      .slice(0, 2)
      .map(item => item.name)
      .join(", ");
    const subText = this.add.text(0, 10, items.length > 2 ? `${itemNames}...` : itemNames, {
      fontSize: "10px",
      color: "#CDAA3D",
      fontFamily: "serif",
    });
    subText.setOrigin(0.5, 0.5);
    notification.add(subText);

    // Start off-screen and slide in
    notification.x = this.scale.width + 110;

    // Slide in animation
    this.tweens.add({
      targets: notification,
      x: notificationX,
      duration: 300,
      ease: "Back.easeOut",
      onComplete: () => {
        // Hold for a moment, then slide out
        this.time.delayedCall(2500, () => {
          this.tweens.add({
            targets: notification,
            x: this.scale.width + 110,
            alpha: 0,
            duration: 300,
            ease: "Power2.easeIn",
            onComplete: () => notification.destroy(),
          });
        });
      },
    });
  }

  private createHealthDisplay() {
    // Health display is now handled by React PlayerBars component
    // This method is kept to prevent errors but does nothing
  }

  private updateHealthDisplay() {
    // Health display is now handled by React PlayerBars component
    // This method is disabled to prevent conflicts
    return;
  }

  private createHotbar() {
    const totalWidth = (SLOT_SIZE + SLOT_PADDING) * HOTBAR_SIZE - SLOT_PADDING;

    // Calculate the position for the hotbar - slightly higher for better aesthetics
    const hotbarX = SCREEN_WIDTH / 2;
    const hotbarY = SCREEN_HEIGHT - 60; // Moved up for more space

    // Create medieval hotbar container
    this.createMedievalHotbarBackground(hotbarX, hotbarY);

    // Create ornate item slots within the hotbar
    const slotStartX = hotbarX - totalWidth / 2 + SLOT_SIZE / 2;

    for (let i = 0; i < HOTBAR_SIZE; i++) {
      // Calculate the position for this slot
      const slotX = slotStartX + i * (SLOT_SIZE + SLOT_PADDING);

      // Create medieval slot frame
      this.createMedievalSlotFrame(slotX, hotbarY, i);

      // Add slot for an item with enhanced styling
      const itemSlot = this.add
        .image(slotX, hotbarY, "iron_ore")
        .setScrollFactor(0)
        .setVisible(false) // Hide initially until we have items
        .setScale(1.2)
        .setDepth(997);

      this.hotbarItems.push(itemSlot);

      // Add slot number with medieval font
      const slotNumber = this.add.text(slotX, hotbarY + 32, `${i + 1}`, {
        fontSize: "14px",
        color: "#D4AF37",
        fontStyle: "bold",
        fontFamily: "serif",
        stroke: "#2F1B14",
        strokeThickness: 2,
      });
      slotNumber.setOrigin(0.5, 0.5);
      slotNumber.setScrollFactor(0);
      slotNumber.setDepth(998);
    }

    // Create enhanced selection indicator
    this.createMedievalSelectionIndicator(slotStartX, hotbarY);

    // Initialize the selection to the first slot (only if player is available)
    if (this.player) {
      this.updateHotbarSelection();
    }

    // Initialize hotbar items from inventory
    this.updateHotbarItems();
  }

  /**
   * Create the medieval background for the hotbar - OPTIMIZED FOR PERFORMANCE
   */
  private createMedievalHotbarBackground(hotbarX: number, hotbarY: number): void {
    const hotbarWidth = (SLOT_SIZE + SLOT_PADDING) * HOTBAR_SIZE + 40;
    const hotbarHeight = 80;

    // Main stone background with simple styling
    const backgroundBase = this.add.graphics();
    backgroundBase.setScrollFactor(0).setDepth(990);

    // Simple stone base
    backgroundBase.fillStyle(0x2f1b14, 0.9);
    backgroundBase.fillRoundedRect(hotbarX - hotbarWidth / 2, hotbarY - hotbarHeight / 2, hotbarWidth, hotbarHeight, 8);

    // Simple border
    backgroundBase.lineStyle(3, 0x8b4513, 1);
    backgroundBase.strokeRoundedRect(
      hotbarX - hotbarWidth / 2,
      hotbarY - hotbarHeight / 2,
      hotbarWidth,
      hotbarHeight,
      8,
    );

    // Inner accent border
    backgroundBase.lineStyle(2, 0xd4af37, 0.8);
    backgroundBase.strokeRoundedRect(
      hotbarX - hotbarWidth / 2 + 4,
      hotbarY - hotbarHeight / 2 + 4,
      hotbarWidth - 8,
      hotbarHeight - 8,
      6,
    );
  }

  /**
   * Create medieval-styled frame for individual slots
   */
  private createMedievalSlotFrame(slotX: number, slotY: number, slotIndex: number): void {
    const slotFrame = this.add.graphics();
    slotFrame.setScrollFactor(0).setDepth(994);

    // Dark slot background
    slotFrame.fillStyle(0x1a1a1a, 0.8);
    slotFrame.fillRoundedRect(slotX - 26, slotY - 26, 52, 52, 4);

    // Simple border
    slotFrame.lineStyle(2, 0x8b4513, 1);
    slotFrame.strokeRoundedRect(slotX - 26, slotY - 26, 52, 52, 4);

    // Inner accent
    slotFrame.lineStyle(1, 0xd4af37, 0.6);
    slotFrame.strokeRoundedRect(slotX - 24, slotY - 24, 48, 48, 3);
  }

  /**
   * Create simplified selection indicator - OPTIMIZED FOR PERFORMANCE
   */
  private createMedievalSelectionIndicator(slotStartX: number, hotbarY: number): void {
    // Create a simple selection indicator
    const selectionContainer = this.add.container(slotStartX, hotbarY);
    selectionContainer.setScrollFactor(0).setDepth(999);

    // Simple glowing border
    const glowGraphics = this.add.graphics();
    glowGraphics.lineStyle(3, 0xffd700, 0.8);
    glowGraphics.strokeRoundedRect(-30, -30, 60, 60, 6);
    selectionContainer.add(glowGraphics);

    this.selectedSlotIndicator = selectionContainer as any;
  }

  private updateHotbarSelection() {
    if (!this.player || !this.selectedSlotIndicator) return;

    const totalWidth = (SLOT_SIZE + SLOT_PADDING) * HOTBAR_SIZE - SLOT_PADDING;
    const slotStartX = SCREEN_WIDTH / 2 - totalWidth / 2 + SLOT_SIZE / 2;

    // Position the selection indicator
    this.selectedSlotIndicator.setPosition(
      slotStartX + (this.player.selectedHotbarSlot || 0) * (SLOT_SIZE + SLOT_PADDING),
      SCREEN_HEIGHT - 60,
    );

    // Simple scale change without animations
    this.hotbarItems.forEach((itemSlot, index) => {
      itemSlot.setScale(index === (this.player.selectedHotbarSlot || 0) ? 1.4 : 1.2);
    });
  }

  /**
   * Update all hotbar item slots based on the inventory
   */
  private updateHotbarItems(): void {
    if (!this.inventoryManager) {
      return;
    }

    // Ensure hotbar items array is initialized
    if (this.hotbarItems.length === 0) {
      return;
    }

    // Get all items in the hotbar
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const hotbarItem = this.inventoryManager.getHotbarItem(i as HotbarIndex);
      this.updateHotbarItemAtIndex(i as HotbarIndex, hotbarItem);
    }
  }

  /**
   * Update a specific hotbar slot with an item
   * @param hotbarIndex The index in the hotbar (0-4)
   * @param item The item to display, or null to clear the slot
   */
  private updateHotbarItemAtIndex(hotbarIndex: HotbarIndex, item: Item | null): void {
    const itemSlot = this.hotbarItems[hotbarIndex];

    if (item) {
      // Set the image texture based on the item's id/type
      itemSlot.setTexture(item.id);
      itemSlot.setVisible(true);

      // Enhanced quantity display for items with quantity > 1
      if (item.quantity > 1) {
        const textPosition = itemSlot.getBottomRight();

        // Check if this item slot already has a quantity text
        const existingText = itemSlot.getData("quantityText") as Phaser.GameObjects.Text;
        if (existingText) {
          existingText.setText(`x${item.quantity}`);
          existingText.setPosition(textPosition.x + 8, textPosition.y + 8);
        } else {
          // Create medieval-styled quantity text
          const quantityText = this.add
            .text(textPosition.x + 8, textPosition.y + 8, `x${item.quantity}`, {
              fontSize: "14px",
              color: "#FFFFFF",
              fontStyle: "bold",
              fontFamily: "serif",
              stroke: "#2F1B14",
              strokeThickness: 3,
              shadow: {
                offsetX: 1,
                offsetY: 1,
                color: "#000000",
                blur: 2,
                fill: true,
              },
            })
            .setOrigin(1, 1) // Set origin to bottom-right
            .setScrollFactor(0)
            .setDepth(999);

          // Add subtle background for quantity text
          const quantityBg = this.add.graphics();
          quantityBg.setScrollFactor(0).setDepth(998);
          quantityBg.fillStyle(0x2f1b14, 0.8);
          quantityBg.fillRoundedRect(textPosition.x - 5, textPosition.y - 3, 28, 18, 3);
          quantityBg.lineStyle(1, 0xd4af37, 0.8);
          quantityBg.strokeRoundedRect(textPosition.x - 5, textPosition.y - 3, 28, 18, 3);

          // Store references for later updates/cleanup
          itemSlot.setData("quantityText", quantityText);
          itemSlot.setData("quantityBg", quantityBg);
        }
      } else {
        // Remove quantity text and background if they exist (for items with quantity = 1)
        const existingText = itemSlot.getData("quantityText") as Phaser.GameObjects.Text;
        const existingBg = itemSlot.getData("quantityBg") as Phaser.GameObjects.Graphics;

        if (existingText) {
          existingText.destroy();
          itemSlot.setData("quantityText", null);
        }
        if (existingBg) {
          existingBg.destroy();
          itemSlot.setData("quantityBg", null);
        }
      }

      // Add subtle shimmer effect for rare items (optional enhancement)
      this.addItemShimmerEffect(itemSlot, item);
    } else {
      // Clear the slot
      itemSlot.setVisible(false);

      // Remove quantity text and background if they exist
      const existingText = itemSlot.getData("quantityText") as Phaser.GameObjects.Text;
      const existingBg = itemSlot.getData("quantityBg") as Phaser.GameObjects.Graphics;

      if (existingText) {
        existingText.destroy();
        itemSlot.setData("quantityText", null);
      }
      if (existingBg) {
        existingBg.destroy();
        itemSlot.setData("quantityBg", null);
      }
    }
  }

  /**
   * Add shimmer effect for special items - DISABLED FOR PERFORMANCE
   */
  private addItemShimmerEffect(itemSlot: Phaser.GameObjects.Image, item: Item): void {
    // DISABLED: Shimmer effects removed to improve gameplay performance
    // Heavy gradient overlays and animations were causing significant lag
    return;

    /* ORIGINAL CODE COMMENTED OUT FOR PERFORMANCE:
    // Add shimmer for certain item types (tools, rare items, etc.)
    const isSpecialItem = item.name.toLowerCase().includes('sword') || 
                         item.name.toLowerCase().includes('diamond') ||
                         item.name.toLowerCase().includes('pickaxe');

    if (isSpecialItem) {
      // Create shimmer overlay
      const shimmer = this.add.graphics();
      shimmer.setScrollFactor(0).setDepth(997);
      
      // Draw a subtle gradient overlay
      shimmer.fillGradientStyle(0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0xFFFFFF, 0.3, 0.1, 0.3, 0.1);
      shimmer.fillRect(itemSlot.x - 20, itemSlot.y - 20, 40, 40);
      
      // Animate the shimmer
      this.tweens.add({
        targets: shimmer,
        alpha: 0,
        duration: 1500,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1
      });
      
      // Store shimmer reference for cleanup
      itemSlot.setData("shimmer", shimmer);
    } else {
      // Remove existing shimmer if item is no longer special
      const existingShimmer = itemSlot.getData("shimmer") as Phaser.GameObjects.Graphics;
      if (existingShimmer) {
        existingShimmer.destroy();
        itemSlot.setData("shimmer", null);
      }
    }
    */
  }

  /**
   * Set up event listeners for interaction feedback in the UI
   */
  private setupInteractionFeedback(): void {
    // For future interaction messages
    // EventBus.on("show-interaction-message", this.handleInteractionMessage, this);
  }

  /**
   * Show a temporary message in the center of the screen
   */
  private showTemporaryMessage(message: string, color = "#ffffff"): void {
    // Create message text in center of screen
    const messageText = this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 2 - 100, message, {
        fontSize: "24px",
        color: color,
        stroke: "#000000",
        strokeThickness: 4,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1000);

    // Animate the message
    this.tweens.add({
      targets: messageText,
      alpha: { from: 1, to: 0 },
      y: "-=50",
      ease: "Power2",
      duration: 2000,
      onComplete: () => {
        messageText.destroy();
      },
    });
  }

  /**
   * Custom method to handle resource cleanup when the scene is stopped
   * Should be called when the scene is stopped or destroyed
   */
  cleanupResources(): void {
    // Remove event listeners
    EventBus.off("player-created", this.handlePlayerCreated, this);
    EventBus.off("hotbar-selection-changed", this.handleHotbarSelectionChanged, this);
    EventBus.off("hotbar-item-changed", this.handleHotbarItemChanged, this);
    EventBus.off("inventory-updated", this.handleInventoryUpdated, this);
    EventBus.off("item-picked-up", this.handleItemPickedUp, this);

    // Health display cleanup removed - no longer needed

    // Clean up hotbar
    if (this.hotbarImage) {
      this.hotbarImage.destroy();
    }
    this.hotbarItems.forEach(item => {
      if (item && item.scene) {
        item.destroy();
      }
    });
    this.hotbarItems = [];

    if (this.selectedSlotIndicator) {
      this.selectedSlotIndicator.destroy();
    }

    // Clean up navigation icons
    if (this.navIconsContainer) {
      this.navIconsContainer.destroy();
      this.navIconsContainer = undefined;
    }
    this.navIcons.forEach(icon => {
      if (icon && icon.scene) {
        icon.destroy();
      }
    });
    this.navIcons = [];

    // Clean up iframe overlay
    this.closeCurrentOverlay();

    // Stop all scene-specific tweens and timers
    this.tweens.killAll();
    this.time.removeAllEvents();
  }

  shutdown(): void {
    this.cleanupResources();

    // Clean up preloaded iframes
    this.preloadedIframes.forEach((data, url) => {
      if (data.container && data.container.parentNode) {
        data.container.remove();
      }
      if (data.overlay) {
        data.overlay.destroy();
      }
    });
    this.preloadedIframes.clear();
  }

  private showTooltip(text: string, x: number, y: number) {
    // Remove existing tooltip
    this.hideTooltip();

    const tooltip = this.add.container(x, y);
    tooltip.setScrollFactor(0).setDepth(1200);

    const bg = this.add.rectangle(0, 0, text.length * 8 + 20, 30, 0x000000, 0.9);
    bg.setStrokeStyle(1, 0xffffff);

    const label = this.add.text(0, 0, text, {
      fontSize: "14px",
      color: "#FFFFFF",
      fontFamily: "monospace",
    });
    label.setOrigin(0.5, 0.5);

    tooltip.add([bg, label]);
    tooltip.setData("isTooltip", true);
  }

  private showEnhancedTooltip(title: string, description: string, key: string, x: number, y: number) {
    // Remove existing tooltip
    this.hideTooltip();

    const tooltip = this.add.container(x, y);
    tooltip.setScrollFactor(0).setDepth(1200);

    // Enhanced tooltip background with medieval styling
    const bg = this.add.rectangle(0, 0, 180, 60, 0x1a5d1a, 0.95);
    bg.setStrokeStyle(2, 0xd4af37);
    bg.setOrigin(0, 0.5);

    // Title text
    const titleText = this.add.text(10, -15, title, {
      fontSize: "14px",
      color: "#D4AF37",
      fontStyle: "bold",
      fontFamily: "Arial",
    });
    titleText.setOrigin(0, 0.5);

    // Description text
    const descText = this.add.text(10, 0, description, {
      fontSize: "11px",
      color: "#FFFFFF",
      fontFamily: "Arial",
    });
    descText.setOrigin(0, 0.5);

    // Key indicator
    const keyText = this.add.text(10, 15, `Press ${key} to open`, {
      fontSize: "10px",
      color: "#CCCCCC",
      fontStyle: "italic",
      fontFamily: "Arial",
    });
    keyText.setOrigin(0, 0.5);

    tooltip.add([bg, titleText, descText, keyText]);
    tooltip.setData("isTooltip", true);
  }

  private hideTooltip() {
    const existingTooltips = this.children.list.filter((child: any) => child.getData && child.getData("isTooltip"));
    existingTooltips.forEach(tooltip => tooltip.destroy());
  }

  private openInGameOverlay(url: string) {
    // Close any existing overlay
    this.closeCurrentOverlay();

    // All pages are now preloaded for instant access
    const preloadedData = this.preloadedIframes.get(url);
    if (preloadedData) {
      // Use preloaded iframe for instant access
      this.showPreloadedOverlay(url);
    } else {
      // Fallback for any non-preloaded URLs - navigate externally
      this.navigateToPage(url);
    }
  }

  private openInGameInventory() {
    // Toggle inventory overlay - if open, close it; if closed, open it
    if (this.currentOverlay && this.overlayType === "inventory") {
      this.closeCurrentOverlay();
      return;
    }

    // Always create a fresh iframe for inventory to avoid conflicts with in-game inventory
    this.closeCurrentOverlay();
    this.createIframeOverlayWithTimeout("/inventory", "INVENTORY");
    this.overlayType = "inventory";
  }

  private openMarketplace() {
    // Toggle marketplace overlay - if open, close it; if closed, open it
    if (this.currentOverlay && this.overlayType === "marketplace") {
      this.closeCurrentOverlay();
      return;
    }

    // Always create a fresh iframe for marketplace to avoid conflicts
    this.closeCurrentOverlay();
    this.createIframeOverlayWithTimeout("/marketplace", "MARKETPLACE");
    this.overlayType = "marketplace";
  }

  /**
   * Show the preloaded marketplace iframe instantly
   */
  private showPreloadedMarketplace(): void {
    const preloadedData = this.preloadedIframes.get("/marketplace");
    if (!preloadedData) return;

    // Set up the overlay properly
    this.setupPreloadedOverlay(preloadedData, "/marketplace");

    // Set current overlay reference
    this.currentOverlay = preloadedData.overlay;
  }

  /**
   * Set up a preloaded overlay for display
   */
  private setupPreloadedOverlay(preloadedData: any, url: string): void {
    const overlayWidth = Math.min(this.scale.width * 0.8, 1200);
    const overlayHeight = Math.min(this.scale.height * 0.85, 800);

    // Clear any existing overlay content
    preloadedData.overlay.removeAll(true);

    // Add background for click detection outside iframe
    const mainBg = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0);

    // Add close button
    const closeButton = this.add.text(overlayWidth / 2 - 15, -overlayHeight / 2 + 15, "✕", {
      fontSize: "18px",
      color: "#FFFFFF",
      fontStyle: "bold",
    });
    closeButton.setOrigin(0.5, 0.5);
    closeButton.setInteractive({ useHandCursor: true });
    closeButton.on("pointerdown", () => {
      this.closeCurrentOverlay();
    });

    // Add hover effects
    closeButton.on("pointerover", () => {
      closeButton.setColor("#FF4444");
      closeButton.setScale(1.3);
    });
    closeButton.on("pointerout", () => {
      closeButton.setColor("#FFFFFF");
      closeButton.setScale(1.0);
    });

    // Add elements to overlay
    preloadedData.overlay.add([mainBg, closeButton]);

    // Position and show the iframe container
    const gameCanvas = this.sys.game.canvas;
    const canvasRect = gameCanvas.getBoundingClientRect();

    preloadedData.container.style.position = "absolute";
    preloadedData.container.style.left = `${canvasRect.left + (canvasRect.width - overlayWidth) / 2}px`;
    preloadedData.container.style.top = `${canvasRect.top + (canvasRect.height - overlayHeight) / 2}px`;
    preloadedData.container.style.width = `${overlayWidth}px`;
    preloadedData.container.style.height = `${overlayHeight}px`;
    preloadedData.container.style.visibility = "visible";
    preloadedData.container.style.pointerEvents = "auto";
    preloadedData.container.style.zIndex = "2001";

    // KEY CHANGE: Toggle from display: none to display: block for instant appearance
    preloadedData.container.style.display = "block";

    // Show the Phaser overlay
    preloadedData.overlay.setVisible(true);

    // Set up click outside detection
    mainBg.setInteractive();
    mainBg.on("pointerdown", (pointer: any) => {
      const mouseX = pointer.event.clientX;
      const mouseY = pointer.event.clientY;

      const iframeLeft = canvasRect.left + (canvasRect.width - overlayWidth) / 2;
      const iframeRight = iframeLeft + overlayWidth;
      const iframeTop = canvasRect.top + (canvasRect.height - overlayHeight) / 2;
      const iframeBottom = iframeTop + overlayHeight;

      if (mouseX < iframeLeft || mouseX > iframeRight || mouseY < iframeTop || mouseY > iframeBottom) {
        this.closeCurrentOverlay();
      }
    });

    // Focus the iframe for immediate interaction
    setTimeout(() => {
      if (preloadedData.iframe) {
        preloadedData.iframe.focus();
      }
    }, 10);
  }

  private openRecipes() {
    // Open web-based recipes page without loading feedback
    if (this.currentOverlay && this.overlayType === "recipes") {
      this.closeCurrentOverlay();
    } else {
      this.closeCurrentOverlay();
      this.createIframeOverlayWithTimeout("/recipes", "RECIPES");
      this.overlayType = "recipes";
    }
  }

  private openLeaderboard() {
    // Open web-based leaderboard page without loading feedback
    if (this.currentOverlay && this.overlayType === "leaderboard") {
      this.closeCurrentOverlay();
    } else {
      this.closeCurrentOverlay();
      this.createIframeOverlayWithTimeout("/leaderboard", "LEADERBOARD");
      this.overlayType = "leaderboard";
    }
  }

  /**
   * Show the preloaded inventory iframe instantly
   */
  private showPreloadedInventory(): void {
    const preloadedData = this.preloadedIframes.get("/inventory");
    if (!preloadedData) return;

    // Set up the overlay properly
    this.setupPreloadedOverlay(preloadedData, "/inventory");

    // Set current overlay reference
    this.currentOverlay = preloadedData.overlay;
  }



  /**
   * Update the position of a preloaded iframe (for window resize handling)
   */
  private updatePreloadedIframePosition(url: string): void {
    const preloadedData = this.preloadedIframes.get(url);
    if (!preloadedData) return;

    const overlayWidth = Math.min(this.scale.width * 0.95, 1400);
    const overlayHeight = Math.min(this.scale.height * 0.9, 900);

    const gameCanvas = this.sys.game.canvas;
    const canvasRect = gameCanvas.getBoundingClientRect();

    preloadedData.container.style.left = `${canvasRect.left + (canvasRect.width - overlayWidth + 30) / 2}px`;
    preloadedData.container.style.top = `${canvasRect.top + (canvasRect.height - overlayHeight) / 2}px`;
  }

  private closeCurrentOverlay() {
    // Clean up any leftover immediate feedback overlays first
    this.cleanupImmediateFeedback();

    if (this.currentOverlay) {
      // Check if this is a preloaded overlay
      const preloadedEntry = Array.from(this.preloadedIframes.entries()).find(
        ([_, data]) => data.overlay === this.currentOverlay,
      );

      if (preloadedEntry) {
        // Hide preloaded overlay instead of destroying it
        const [url, data] = preloadedEntry;
        data.overlay.setVisible(false);
        // KEY CHANGE: Use display: none for instant hiding/showing
        data.container.style.display = "none";
        data.container.style.visibility = "hidden";
        data.container.style.pointerEvents = "none";
      } else {
        // Destroy legacy overlay
        this.currentOverlay.destroy();
      }

      this.currentOverlay = undefined;
      this.overlayType = undefined;
    }

    // Clean up legacy iframe elements
    if (this.currentIframe) {
      this.currentIframe.remove();
      this.currentIframe = undefined;
    }

    if (this.iframeContainer) {
      this.iframeContainer.remove();
      this.iframeContainer = undefined;
    }
  }

  /**
   * Clean up any immediate feedback overlays that might still be showing
   */
  private cleanupImmediateFeedback(): void {
    // Find and destroy any immediate feedback overlays
    this.children.list.forEach(child => {
      if (child instanceof Phaser.GameObjects.Container && child.depth === 1999) {
        // This is likely an immediate feedback overlay, destroy it
        child.destroy();
      }
    });
  }

  private navigateToPage(url: string) {
    if (typeof window !== "undefined") {
      // Small delay for visual feedback
      this.time.delayedCall(200, () => {
        window.location.href = url;
      });
    }
  }

  private createIframeOverlay(url: string, title: string) {
    // Create main overlay container with centered positioning
    this.currentOverlay = this.add.container(this.scale.width / 2, this.scale.height / 2);
    this.currentOverlay.setScrollFactor(0).setDepth(2000);

    // Smaller sizing for better user experience
    const overlayWidth = Math.min(this.scale.width * 0.8, 1200);
    const overlayHeight = Math.min(this.scale.height * 0.85, 800);

    // Completely invisible background - only for click detection OUTSIDE iframe
    const mainBg = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0);

    // Floating close button with subtle styling
    const closeButton = this.add.text(overlayWidth / 2 - 15, -overlayHeight / 2 + 15, "✕", {
      fontSize: "18px",
      color: "#FFFFFF",
      fontStyle: "bold",
    });
    closeButton.setOrigin(0.5, 0.5);
    closeButton.setInteractive({ useHandCursor: true });
    closeButton.on("pointerdown", () => this.closeCurrentOverlay());

    // Subtle hover effect for close button
    closeButton.on("pointerover", () => {
      closeButton.setColor("#FF4444");
      closeButton.setScale(1.3);
    });
    closeButton.on("pointerout", () => {
      closeButton.setColor("#FFFFFF");
      closeButton.setScale(1.0);
    });

    // Create iframe container div - optimized for interaction
    this.iframeContainer = document.createElement("div");
    this.iframeContainer.style.position = "absolute";
    this.iframeContainer.style.width = `${overlayWidth}px`;
    this.iframeContainer.style.height = `${overlayHeight}px`;
    this.iframeContainer.style.border = "none";
    this.iframeContainer.style.borderRadius = "0px";
    this.iframeContainer.style.overflow = "hidden";
    this.iframeContainer.style.backgroundColor = "transparent";
    this.iframeContainer.style.zIndex = "2001";

    // Ensure iframe container can receive all pointer events immediately
    this.iframeContainer.style.pointerEvents = "auto";
    this.iframeContainer.style.userSelect = "auto";

    // Center the iframe container perfectly
    const gameCanvas = this.sys.game.canvas;
    const canvasRect = gameCanvas.getBoundingClientRect();
    this.iframeContainer.style.left = `${canvasRect.left + (canvasRect.width - overlayWidth) / 2}px`;
    this.iframeContainer.style.top = `${canvasRect.top + (canvasRect.height - overlayHeight) / 2}px`;

    // Create iframe element - optimized for immediate interaction
    this.currentIframe = document.createElement("iframe");
    this.currentIframe.src = url;
    this.currentIframe.style.width = "100%";
    this.currentIframe.style.height = "100%";
    this.currentIframe.style.border = "none";
    this.currentIframe.style.backgroundColor = "transparent";
    this.currentIframe.style.display = "block";
    this.currentIframe.style.opacity = "1";

    // Critical: Ensure iframe receives all pointer events immediately
    this.currentIframe.style.pointerEvents = "auto";
    this.currentIframe.style.userSelect = "auto";
    this.currentIframe.style.touchAction = "auto";

    // Remove conflicting attributes that might delay interaction
    this.currentIframe.setAttribute("seamless", "");
    // Allow scrolling if needed for better interaction
    this.currentIframe.removeAttribute("scrolling");

    // Optimize iframe loading for immediate interaction
    this.currentIframe.onload = () => {
      // Focus the iframe content immediately when loaded
      try {
        if (this.currentIframe) {
          this.currentIframe.focus();
          // Also try to focus the iframe content window
          this.currentIframe.contentWindow?.focus();
        }
      } catch (e) {
        // Silent fail for cross-origin content
      }

      const preloadedData = this.preloadedIframes.get(url);
      if (preloadedData) {
        preloadedData.isLoaded = true;
      }
    };

    // Handle iframe errors
    this.currentIframe.onerror = () => {
      setTimeout(() => {
        this.closeCurrentOverlay();
      }, 3000);
    };

    // Add iframe to container first
    this.iframeContainer.appendChild(this.currentIframe);

    // Add iframe container to document body
    document.body.appendChild(this.iframeContainer);

    // Add only essential elements to overlay
    this.currentOverlay.add([mainBg, closeButton]);

    // Improved click outside detection - only close when clicking outside iframe area
    mainBg.setInteractive();
    mainBg.on("pointerdown", (pointer: any) => {
      // More precise click detection - convert pointer coordinates properly
      const gameCanvas = this.sys.game.canvas;
      const canvasRect = gameCanvas.getBoundingClientRect();

      // Get actual mouse position relative to the page
      const mouseX = pointer.event.clientX;
      const mouseY = pointer.event.clientY;

      // Calculate iframe bounds in page coordinates
      const iframeLeft = canvasRect.left + (canvasRect.width - overlayWidth) / 2;
      const iframeRight = iframeLeft + overlayWidth;
      const iframeTop = canvasRect.top + (canvasRect.height - overlayHeight) / 2;
      const iframeBottom = iframeTop + overlayHeight;

      // Only close if click is genuinely outside the iframe
      if (mouseX < iframeLeft || mouseX > iframeRight || mouseY < iframeTop || mouseY > iframeBottom) {
        this.closeCurrentOverlay();
      }
    });

    // Store preloaded iframe data
    this.preloadedIframes.set(url, {
      container: this.iframeContainer,
      iframe: this.currentIframe,
      overlay: this.currentOverlay,
      isLoaded: false,
    });

    // Immediately focus the iframe container to enable interaction
    setTimeout(() => {
      if (this.iframeContainer) {
        this.iframeContainer.focus();
      }
    }, 10);
  }

  private createIframeOverlayWithTimeout(url: string, title: string) {
    // Create main overlay container with centered positioning
    this.currentOverlay = this.add.container(this.scale.width / 2, this.scale.height / 2);
    this.currentOverlay.setScrollFactor(0).setDepth(2000);

    // Smaller sizing for better user experience
    const overlayWidth = Math.min(this.scale.width * 0.8, 1200);
    const overlayHeight = Math.min(this.scale.height * 0.85, 800);

    // Completely invisible background - only for click detection OUTSIDE iframe
    const mainBg = this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0);

    // Floating close button with subtle styling
    const closeButton = this.add.text(overlayWidth / 2 - 15, -overlayHeight / 2 + 15, "✕", {
      fontSize: "18px",
      color: "#FFFFFF",
      fontStyle: "bold",
    });
    closeButton.setOrigin(0.5, 0.5);
    closeButton.setInteractive({ useHandCursor: true });
    closeButton.on("pointerdown", () => this.closeCurrentOverlay());

    // Subtle hover effect for close button
    closeButton.on("pointerover", () => {
      closeButton.setColor("#FF4444");
      closeButton.setScale(1.3);
    });
    closeButton.on("pointerout", () => {
      closeButton.setColor("#FFFFFF");
      closeButton.setScale(1.0);
    });

    // Create iframe container div - optimized for interaction
    this.iframeContainer = document.createElement("div");
    this.iframeContainer.style.position = "absolute";
    this.iframeContainer.style.width = `${overlayWidth}px`;
    this.iframeContainer.style.height = `${overlayHeight}px`;
    this.iframeContainer.style.border = "none";
    this.iframeContainer.style.borderRadius = "0px";
    this.iframeContainer.style.overflow = "hidden";
    this.iframeContainer.style.backgroundColor = "transparent";
    this.iframeContainer.style.zIndex = "2001";

    // Ensure iframe container can receive all pointer events immediately
    this.iframeContainer.style.pointerEvents = "auto";
    this.iframeContainer.style.userSelect = "auto";

    // Center the iframe container perfectly
    const gameCanvas = this.sys.game.canvas;
    const canvasRect = gameCanvas.getBoundingClientRect();
    this.iframeContainer.style.left = `${canvasRect.left + (canvasRect.width - overlayWidth) / 2}px`;
    this.iframeContainer.style.top = `${canvasRect.top + (canvasRect.height - overlayHeight) / 2}px`;

    // Create iframe element - optimized for immediate interaction
    this.currentIframe = document.createElement("iframe");
    this.currentIframe.src = url;
    this.currentIframe.style.width = "100%";
    this.currentIframe.style.height = "100%";
    this.currentIframe.style.border = "none";
    this.currentIframe.style.backgroundColor = "transparent";
    this.currentIframe.style.display = "block";
    this.currentIframe.style.opacity = "1";

    // Critical: Ensure iframe receives all pointer events immediately
    this.currentIframe.style.pointerEvents = "auto";
    this.currentIframe.style.userSelect = "auto";
    this.currentIframe.style.touchAction = "auto";

    // Remove conflicting attributes that might delay interaction
    this.currentIframe.setAttribute("seamless", "");
    // Allow scrolling if needed for better interaction
    this.currentIframe.removeAttribute("scrolling");

    // Optimize iframe loading for immediate interaction
    this.currentIframe.onload = () => {
      // Focus the iframe content immediately when loaded
      try {
        if (this.currentIframe) {
          this.currentIframe.focus();
          // Also try to focus the iframe content window
          this.currentIframe.contentWindow?.focus();
        }
      } catch (e) {
        // Silent fail for cross-origin content
      }

      const preloadedData = this.preloadedIframes.get(url);
      if (preloadedData) {
        preloadedData.isLoaded = true;
      }
    };

    // Handle iframe errors
    this.currentIframe.onerror = () => {
      setTimeout(() => {
        this.closeCurrentOverlay();
      }, 3000);
    };

    // Add iframe to container first
    this.iframeContainer.appendChild(this.currentIframe);

    // Add iframe container to document body
    document.body.appendChild(this.iframeContainer);

    // Add only essential elements to overlay
    this.currentOverlay.add([mainBg, closeButton]);

    // Improved click outside detection - only close when clicking outside iframe area
    mainBg.setInteractive();
    mainBg.on("pointerdown", (pointer: any) => {
      // More precise click detection - convert pointer coordinates properly
      const gameCanvas = this.sys.game.canvas;
      const canvasRect = gameCanvas.getBoundingClientRect();

      // Get actual mouse position relative to the page
      const mouseX = pointer.event.clientX;
      const mouseY = pointer.event.clientY;

      // Calculate iframe bounds in page coordinates
      const iframeLeft = canvasRect.left + (canvasRect.width - overlayWidth) / 2;
      const iframeRight = iframeLeft + overlayWidth;
      const iframeTop = canvasRect.top + (canvasRect.height - overlayHeight) / 2;
      const iframeBottom = iframeTop + overlayHeight;

      // Only close if click is genuinely outside the iframe
      if (mouseX < iframeLeft || mouseX > iframeRight || mouseY < iframeTop || mouseY > iframeBottom) {
        this.closeCurrentOverlay();
      }
    });

    // Store preloaded iframe data
    this.preloadedIframes.set(url, {
      container: this.iframeContainer,
      iframe: this.currentIframe,
      overlay: this.currentOverlay,
      isLoaded: false,
    });

    // Immediately focus the iframe container to enable interaction
    setTimeout(() => {
      if (this.iframeContainer) {
        this.iframeContainer.focus();
      }
    }, 10);
  }

  /**
   * Update all preloaded iframe positions (call on window resize)
   */
  private updateAllPreloadedIframePositions(): void {
    this.preloadedIframes.forEach((data, url) => {
      this.updatePreloadedIframePosition(url);
    });
  }

  private createNavigationIcons(): void {
    // Create container for navigation icons
    this.navIconsContainer = this.add.container(60, SCREEN_HEIGHT / 2);
    this.navIconsContainer.setScrollFactor(0).setDepth(1000);

    // Array of navigation items with modern Stardew Valley styling
    const navItems = [
      {
        name: "inventory",
        label: "Inventory",
        baseColor: 0x8b7355, // Warm brown
        lightColor: 0xa68b5b, // Light tan
        darkColor: 0x6b5b4f, // Dark brown
        accentColor: 0xf4e4bc, // Cream
        action: () => this.openInGameInventory(),
      },
      {
        name: "marketplace",
        label: "Marketplace",
        baseColor: 0x6b8e23, // Olive green
        lightColor: 0x7ba428, // Light olive
        darkColor: 0x556b2f, // Dark olive
        accentColor: 0xadff2f, // Green yellow
        action: () => this.openMarketplace(),
      },
      {
        name: "recipes",
        label: "Recipes",
        baseColor: 0xcd853f, // Peru
        lightColor: 0xdeb887, // Burlywood
        darkColor: 0xa0522d, // Sienna
        accentColor: 0xf5deb3, // Wheat
        action: () => this.openRecipes(),
      },
      {
        name: "leaderboard",
        label: "Leaderboard",
        baseColor: 0x4682b4, // Steel blue
        lightColor: 0x5f9ea0, // Cadet blue
        darkColor: 0x2f4f4f, // Dark slate gray
        accentColor: 0x87ceeb, // Sky blue
        action: () => this.openLeaderboard(),
      },
    ];

    navItems.forEach((item, index) => {
      const yOffset = (index - 1.5) * 80; // Center the icons vertically
      const navIcon = this.add.container(0, yOffset);

      // Create modern Stardew Valley-style background
      const iconBackground = this.add.graphics();

      const drawModernBackground = (isHovered: boolean = false, isPressed: boolean = false) => {
        iconBackground.clear();

        const size = 52;
        const radius = 12;
        const x = -size / 2;
        const y = -size / 2;

        // Main background with soft gradient
        const currentColor = isHovered ? item.lightColor : item.baseColor;
        const gradientTop = isHovered ? item.accentColor : item.lightColor;

        iconBackground.fillGradientStyle(gradientTop, gradientTop, currentColor, currentColor, 1, 1, 1, 1);
        iconBackground.fillRoundedRect(x, y, size, size, radius);

        // Soft outer glow
        if (isHovered) {
          iconBackground.lineStyle(3, item.accentColor, 0.3);
          iconBackground.strokeRoundedRect(x - 2, y - 2, size + 4, size + 4, radius + 2);
        }

        // Inner highlight
        iconBackground.fillGradientStyle(
          0xffffff,
          0xffffff,
          0xffffff,
          0xffffff,
          isHovered ? 0.4 : 0.2,
          isHovered ? 0.4 : 0.2,
          0.1,
          0.1,
        );
        iconBackground.fillRoundedRect(x + 2, y + 2, size - 4, size - 4, radius - 2);

        // Subtle border
        iconBackground.lineStyle(2, item.darkColor, 0.6);
        iconBackground.strokeRoundedRect(x, y, size, size, radius);

        if (isPressed) {
          // Pressed effect - darker overlay with inset shadow
          iconBackground.fillStyle(item.darkColor, 0.4);
          iconBackground.fillRoundedRect(x + 1, y + 1, size - 2, size - 2, radius - 1);
        }
      };

      // Initial draw
      drawModernBackground();

      // Create modern Stardew Valley-style icons
      const iconGraphics = this.add.graphics();

      const drawCartoonIcon = (iconName: string, isHovered: boolean = false) => {
        iconGraphics.clear();

        const glowColor = isHovered ? 0xffffff : 0x000000;
        const glowAlpha = isHovered ? 0.8 : 0.3;

        switch (iconName) {
          case "inventory":
            // Cartoon backpack like the brown bag in screenshot
            // Main bag body - brown with gradient
            iconGraphics.fillGradientStyle(0xcd853f, 0xcd853f, 0x8b4513, 0x8b4513, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-12, -8, 24, 16, 3);

            // Dark outline
            iconGraphics.lineStyle(2, 0x654321, 1);
            iconGraphics.strokeRoundedRect(-12, -8, 24, 16, 3);

            // Bag flap - lighter brown
            iconGraphics.fillGradientStyle(0xdeb887, 0xdeb887, 0xcd853f, 0xcd853f, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-10, -12, 20, 6, 2);
            iconGraphics.lineStyle(2, 0x8b4513, 1);
            iconGraphics.strokeRoundedRect(-10, -12, 20, 6, 2);

            // Golden buckle
            iconGraphics.fillGradientStyle(0xffd700, 0xffd700, 0xdaa520, 0xdaa520, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-4, -10, 8, 3, 1);
            iconGraphics.lineStyle(1, 0xb8860b, 1);
            iconGraphics.strokeRoundedRect(-4, -10, 8, 3, 1);

            // Straps - dark brown
            iconGraphics.fillStyle(0x654321, 1);
            iconGraphics.fillRoundedRect(-14, -6, 3, 14, 1);
            iconGraphics.fillRoundedRect(11, -6, 3, 14, 1);

            // Front pocket outline
            iconGraphics.lineStyle(2, 0x654321, 1);
            iconGraphics.strokeRoundedRect(-8, -4, 16, 10, 2);

            // Highlight on top
            iconGraphics.fillStyle(0xffffff, 0.3);
            iconGraphics.fillRoundedRect(-10, -11, 20, 2, 1);
            break;

          case "marketplace":
            // Cartoon shop like the red basket in screenshot
            // Main basket body - red with gradient
            iconGraphics.fillGradientStyle(0xff4444, 0xff4444, 0xcc2222, 0xcc2222, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-11, -6, 22, 12, 2);

            // Dark outline
            iconGraphics.lineStyle(2, 0x990000, 1);
            iconGraphics.strokeRoundedRect(-11, -6, 22, 12, 2);

            // Handle - metallic gray
            iconGraphics.lineStyle(3, 0x888888, 1);
            iconGraphics.strokeCircle(-8, -10, 4);
            iconGraphics.strokeCircle(8, -10, 4);

            // Handle highlights
            iconGraphics.lineStyle(1, 0xcccccc, 1);
            iconGraphics.strokeCircle(-8, -11, 3);
            iconGraphics.strokeCircle(8, -11, 3);

            // Front design - lighter red stripe
            iconGraphics.fillStyle(0xff6666, 1);
            iconGraphics.fillRoundedRect(-9, -3, 18, 2, 1);

            // Bottom highlight
            iconGraphics.fillStyle(0xffffff, 0.4);
            iconGraphics.fillRoundedRect(-9, 4, 18, 2, 1);
            break;

          case "recipes":
            // Cartoon book like the orange book in screenshot
            // Book pages - white
            iconGraphics.fillStyle(0xfffff0, 1);
            iconGraphics.fillRoundedRect(-9, -11, 18, 22, 2);

            // Book cover - orange with gradient
            iconGraphics.fillGradientStyle(0xff8c00, 0xff8c00, 0xe67300, 0xe67300, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-10, -12, 20, 24, 3);

            // Dark outline
            iconGraphics.lineStyle(2, 0xb8860b, 1);
            iconGraphics.strokeRoundedRect(-10, -12, 20, 24, 3);

            // Book spine - darker orange
            iconGraphics.fillGradientStyle(0xe67300, 0xe67300, 0xcc5500, 0xcc5500, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-10, -12, 4, 24, 3);

            // Page lines
            iconGraphics.lineStyle(1, 0x666666, 1);
            for (let i = 0; i < 5; i++) {
              iconGraphics.strokeRoundedRect(-6, -8 + i * 3, 10, 1, 0.5);
            }

            // Golden bookmark
            iconGraphics.fillGradientStyle(0xffd700, 0xffd700, 0xdaa520, 0xdaa520, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-1, -12, 2, 16, 1);

            // Cover highlight
            iconGraphics.fillStyle(0xffffff, 0.3);
            iconGraphics.fillRoundedRect(-8, -11, 16, 3, 2);
            break;

          case "leaderboard":
            // Cartoon trophy like the golden trophy in screenshot
            // Trophy cup - golden with gradient
            iconGraphics.fillGradientStyle(0xffd700, 0xffd700, 0xdaa520, 0xdaa520, 1, 1, 1, 1);
            iconGraphics.fillEllipse(0, -6, 16, 12);

            // Dark outline
            iconGraphics.lineStyle(2, 0xb8860b, 1);
            iconGraphics.strokeEllipse(0, -6, 16, 12);

            // Trophy handles - golden
            iconGraphics.lineStyle(3, 0xffd700, 1);
            iconGraphics.strokeCircle(-12, -6, 4);
            iconGraphics.strokeCircle(12, -6, 4);

            // Handle outlines
            iconGraphics.lineStyle(1, 0xb8860b, 1);
            iconGraphics.strokeCircle(-12, -6, 4);
            iconGraphics.strokeCircle(12, -6, 4);

            // Trophy stem - silver
            iconGraphics.fillGradientStyle(0xc0c0c0, 0xc0c0c0, 0x888888, 0x888888, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-3, 2, 6, 6, 1);
            iconGraphics.lineStyle(1, 0x666666, 1);
            iconGraphics.strokeRoundedRect(-3, 2, 6, 6, 1);

            // Trophy base - dark wood
            iconGraphics.fillGradientStyle(0x8b4513, 0x8b4513, 0x654321, 0x654321, 1, 1, 1, 1);
            iconGraphics.fillRoundedRect(-10, 8, 20, 4, 2);
            iconGraphics.lineStyle(1, 0x4a2c17, 1);
            iconGraphics.strokeRoundedRect(-10, 8, 20, 4, 2);

            // Crown gems - colorful dots
            iconGraphics.fillStyle(0xff0000, 1);
            iconGraphics.fillCircle(-4, -12, 1.5);
            iconGraphics.fillStyle(0x00ff00, 1);
            iconGraphics.fillCircle(0, -14, 1.5);
            iconGraphics.fillStyle(0x0080ff, 1);
            iconGraphics.fillCircle(4, -12, 1.5);

            // Cup highlight
            iconGraphics.fillStyle(0xffffff, 0.4);
            iconGraphics.fillEllipse(0, -9, 12, 6);
            break;
        }

        // Add glow effect for hover
        if (isHovered) {
          iconGraphics.postFX?.addGlow(item.accentColor, 6, 0, false, 0.5, 12);
        }
      };

      // Initial icon draw
      drawCartoonIcon(item.name);

      // Add modern Stardew Valley-style text labels
      const label = this.add
        .text(0, 38, item.label, {
          fontSize: "12px",
          color: "#F5F5DC",
          fontFamily: "Arial, sans-serif",
          fontStyle: "bold",
          stroke: "#2F4F4F",
          strokeThickness: 2,
        })
        .setOrigin(0.5, 0.5);

      // Add modern key indicator
      const keyIndicator = this.add
        .text(0, 52, item.key, {
          fontSize: "9px",
          color: "#E6E6FA",
          fontFamily: "Arial, sans-serif",
          stroke: "#2F4F4F",
          strokeThickness: 1,
        })
        .setOrigin(0.5, 0.5);

      // Add elements to icon container
      navIcon.add([iconBackground, iconGraphics, label, keyIndicator]);

      // Make interactive
      navIcon.setSize(48, 70);
      navIcon.setInteractive({ useHandCursor: true });

      // Add modern hover effects
      navIcon.on("pointerover", () => {
        drawModernBackground(true);
        drawCartoonIcon(item.name, true);

        // Highlight text with warm colors
        label.setColor("#FFFACD");
        keyIndicator.setColor("#F0E68C");

        // Smooth scale animation
        this.tweens.add({
          targets: navIcon,
          scaleX: 1.15,
          scaleY: 1.15,
          duration: 150,
          ease: "Back.easeOut",
        });

        // Add gentle glow effect
        iconGraphics.postFX?.addGlow(item.accentColor, 4, 0, false, 0.3, 8);
      });

      navIcon.on("pointerout", () => {
        drawModernBackground();
        drawCartoonIcon(item.name);

        // Reset text colors
        label.setColor("#F5F5DC");
        keyIndicator.setColor("#E6E6FA");

        // Smooth scale back
        this.tweens.add({
          targets: navIcon,
          scaleX: 1,
          scaleY: 1,
          duration: 150,
          ease: "Back.easeOut",
        });

        // Remove glow
        iconGraphics.postFX?.clear();
      });

      // Add modern press effect
      navIcon.on("pointerdown", () => {
        drawModernBackground(true, true);



        // Smooth press animation
        this.tweens.add({
          targets: navIcon,
          scaleX: 0.95,
          scaleY: 0.95,
          duration: 80,
          ease: "Power2",
          yoyo: true,
          onComplete: () => {
            // Gentle sparkle effect
            const sparkle = this.add.graphics();
            sparkle.fillStyle(item.accentColor, 0.8);
            sparkle.fillCircle(0, 0, 3);
            navIcon.add(sparkle);

            this.tweens.add({
              targets: sparkle,
              scaleX: 2,
              scaleY: 2,
              alpha: 0,
              duration: 200,
              ease: "Power2",
              onComplete: () => sparkle.destroy(),
            });

            // Reset background after press
            this.time.delayedCall(100, () => {
              drawModernBackground(true);
            });
          },
        });

        // Play button sound
        const SoundManager = require("../managers/SoundManager").default;
        SoundManager.getInstance().playGeneralButtonSound();
        
        // Execute the action
        item.action();
      });

      // Add to navigation container
      if (this.navIconsContainer) {
        this.navIconsContainer.add(navIcon);
      }
      this.navIcons.push(navIcon);
    });
  }
}
