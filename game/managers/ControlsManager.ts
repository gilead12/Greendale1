import GridEngine, { Direction } from "grid-engine";
import { EventBus } from "~~/game/EventBus";
import { HotbarSelectionChangedEvent } from "~~/game/EventTypes";
import SystemManager from "~~/game/SystemManager";
import { SPRITE_ID } from "~~/game/entities/Player";
import InputComponent from "~~/game/input/InputComponent";
import { Item } from "~~/game/resources/Item";
import Game from "~~/game/scenes/Game";

export default class ControlsManager {
  private sysManager: SystemManager = SystemManager.instance;
  private isBlockchainTransactionInProgress = false;
  private inputStateCleanupTimer?: Phaser.Time.TimerEvent;
  private lastInputClearTime = 0;

  constructor(
    private game: Game,
    readonly inputComponent: InputComponent,
    private gridEngine: GridEngine,
  ) {
    // Listen for blockchain transaction events to prevent input interference
    this.setupBlockchainTransactionListeners();
  }

  /**
   * Setup listeners for blockchain transactions to prevent input interference
   */
  private setupBlockchainTransactionListeners(): void {
    // Listen for save events that might trigger blockchain transactions
    EventBus.on("inventory-updated", () => {
      this.handlePotentialBlockchainTransaction();
    });

    EventBus.on("crop-planted", () => {
      this.handlePotentialBlockchainTransaction();
    });

    EventBus.on("crop-harvested", () => {
      this.handlePotentialBlockchainTransaction();
    });

    EventBus.on("player-health-changed", () => {
      this.handlePotentialBlockchainTransaction();
    });

    // Listen for crafting events which trigger immediate blockchain saves
    EventBus.on("craft-item", () => {
      this.handlePotentialBlockchainTransaction();
    });
  }

  /**
   * Handle potential blockchain transaction interference
   */
  private handlePotentialBlockchainTransaction(): void {
    // Mark that a blockchain transaction might be in progress
    this.isBlockchainTransactionInProgress = true;

    // Clear any stuck input states immediately
    this.clearInputStates();

    // Reset the flag after a short delay (blockchain transactions are usually quick)
    setTimeout(() => {
      this.isBlockchainTransactionInProgress = false;
      this.clearInputStates(); // Clear again to ensure clean state
    }, 2000); // 2 seconds should be enough for most blockchain operations
  }

  /**
   * Clear all input states to prevent stuck movement
   */
  private clearInputStates(): void {
    const now = Date.now();

    // Throttle input clearing to prevent excessive calls - reduced from 100ms to 50ms for faster response
    if (now - this.lastInputClearTime < 50) return;
    this.lastInputClearTime = now;

    try {
      // Stop any current movement
      this.gridEngine.stopMovement(SPRITE_ID);

      // Clear keyboard input states
      if (this.inputComponent.cursorKeys) {
        // Reset cursor key states
        this.inputComponent.cursorKeys.up.isDown = false;
        this.inputComponent.cursorKeys.down.isDown = false;
        this.inputComponent.cursorKeys.left.isDown = false;
        this.inputComponent.cursorKeys.right.isDown = false;
      }

      // Clear WASD key states
      if (this.inputComponent.wKey) this.inputComponent.wKey.isDown = false;
      if (this.inputComponent.aKey) this.inputComponent.aKey.isDown = false;
      if (this.inputComponent.sKey) this.inputComponent.sKey.isDown = false;
      if (this.inputComponent.dKey) this.inputComponent.dKey.isDown = false;

      // Force a brief input reset
      if (this.game.input.keyboard) {
        this.game.input.keyboard.resetKeys();
      }

    } catch (error) {
    }
  }

  setupControls(): void {
    // Inventory controls - Re-enabled: E key opens in-game Phaser inventory
    this.inputComponent.inventoryKey.on("up", () => {
      if (this.game.scene.isActive("InventoryMenu")) {
        this.game.scene.stop("InventoryMenu");
        this.game.player.enableMovement();
      } else {
        this.game.scene.launch("InventoryMenu", {
          inventoryManager: this.sysManager.inventoryManager,
          craftingManager: this.sysManager.craftingManager,
        });
        this.game.player.disableMovement();
      }
    });

    // REMOVED: Navigation key bindings (M, R, L) - use icons only
    // Users must click the HUD icons to access marketplace, recipes, and leaderboard

    // Action key
    this.inputComponent.actionKey.on("up", () => {
      this.sysManager.interactionManager.pickupItem();
    });

    // Hotbar number keys (1-5)
    this.setupHotbarControls();

    // Setup periodic input state cleanup
    this.setupPeriodicInputCleanup();
  }

  /**
   * Setup periodic input state cleanup to prevent stuck inputs
   */
  private setupPeriodicInputCleanup(): void {
    // Clean up input states every 5 seconds as a safety measure
    this.inputStateCleanupTimer = this.game.time.addEvent({
      delay: 5000, // 5 seconds
      callback: () => {
        // Only clean if no recent user input
        const timeSinceLastInput = Date.now() - this.lastInputClearTime;
        if (timeSinceLastInput > 3000) {
          // 3 seconds since last clear
          this.clearInputStates();
        }
      },
      loop: true,
    });
  }

  private setupHotbarControls(): void {
    // Setup number keys (1-5) for hotbar selection using the input component
    for (let i = 0; i < 5; i++) {
      const index = i; // Capture the current index in closure
      this.inputComponent.hotbarKeys[i].on("down", () => {
        this.game.player.selectedHotbarSlot = index;
      });
    }

    // Setup mouse wheel for cycling through hotbar slots
    this.game.input.on("wheel", (pointer: any, gameObjects: any, deltaX: number, deltaY: number) => {
      if (deltaY > 0) {
        this.game.player.selectNextHotbarSlot();
      } else if (deltaY < 0) {
        this.game.player.selectPreviousHotbarSlot();
      }
    });

    // Listen for hotbar selection changes to handle item usage
    EventBus.on("hotbar-selection-changed", this.handleHotbarSelection.bind(this));
  }

  private handleHotbarSelection(event: HotbarSelectionChangedEvent): void {
    const selectedItem = this.sysManager.inventoryManager.getHotbarItem(event.slotIndex);
    if (selectedItem) {
    }
  }

  update(): void {
    // 🔒 SAFETY: Don't process movement input during blockchain transactions
    if (this.isBlockchainTransactionInProgress) {
      // Clear any movement and return early
      this.gridEngine.stopMovement(SPRITE_ID);
      return;
    }

    if (this.game.player.isMovementEnabled) {
      // 🔒 SAFETY: Check input states more carefully to prevent stuck movement
      const isUpPressed = this.inputComponent.isUpDown;
      const isDownPressed = this.inputComponent.isDownDown;
      const isLeftPressed = this.inputComponent.isLeftDown;
      const isRightPressed = this.inputComponent.isRightDown;

      // Only allow one direction at a time and clear conflicting inputs
      if (isUpPressed && !isDownPressed && !isLeftPressed && !isRightPressed) {
        this.gridEngine.move(SPRITE_ID, Direction.UP);
      } else if (isDownPressed && !isUpPressed && !isLeftPressed && !isRightPressed) {
        this.gridEngine.move(SPRITE_ID, Direction.DOWN);
      } else if (isLeftPressed && !isUpPressed && !isDownPressed && !isRightPressed) {
        this.gridEngine.move(SPRITE_ID, Direction.LEFT);
      } else if (isRightPressed && !isUpPressed && !isDownPressed && !isLeftPressed) {
        this.gridEngine.move(SPRITE_ID, Direction.RIGHT);
      } else if (isUpPressed || isDownPressed || isLeftPressed || isRightPressed) {
        // Multiple directions pressed or conflicting input - stop movement and clear states
        this.gridEngine.stopMovement(SPRITE_ID);
        this.clearInputStates();
      }
    }

    for (let i = 0; i < this.inputComponent.hotbarKeys.length; i++) {
      if (this.inputComponent.isHotbarKeyJustDown(i)) {
        this.game.player.selectedHotbarSlot = i;
      }
    }

    // Check for item use key press
    if (this.inputComponent.isItemUseKeyJustDown) {
      const selectedSlot = this.game.player.selectedHotbarSlot;
      const selectedItem = this.sysManager.inventoryManager.getHotbarItem(selectedSlot);
      if (selectedItem) {
        this.sysManager.interactionManager.useHotbarItem(selectedSlot, selectedItem);
      }
    }

    // 🔒 EMERGENCY: Check for escape key to manually clear stuck inputs
    if (this.inputComponent.isEscapeKeyJustDown) {
      this.clearInputStates();
      this.game.player.forceInputClear();

      // Show brief feedback to player
      if (this.game.scene.isActive("HUD")) {
        // You could add a brief message here if needed
      }
    }
  }

  /**
   * Force clear all input states - useful for external calls
   */
  public forceInputClear(): void {
    this.clearInputStates();
  }

  /**
   * Clean up resources when the manager is destroyed
   */
  destroy(): void {
    // Clean up event listeners
    EventBus.off("inventory-updated");
    EventBus.off("crop-planted");
    EventBus.off("crop-harvested");
    EventBus.off("player-health-changed");
    EventBus.off("craft-item");
    EventBus.off("hotbar-selection-changed");

    // Clean up timer
    if (this.inputStateCleanupTimer) {
      this.inputStateCleanupTimer.destroy();
    }

    // Final input clear
    this.clearInputStates();
  }
}
