import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import { SPRITE_ID } from "../entities/Player";
import { Item, MaterialCategory } from "../resources/Item";
import Game from "../scenes/Game";
import SoundManager from "./SoundManager";

import GridEngine, { Direction, Position } from "grid-engine";
import { EventMap } from "~~/game/EventTypes";
import { HotbarIndex } from "~~/game/managers/InventoryManager";
import CombinedBlocks from "~~/game/resources/combined-blocks.json";
import InteractionData from "~~/game/resources/interactable.json";
import { LayerPosition } from "~~/game/types";
import {
  COLLISION_TILE_IDS,
  LayerName,
  getMultipleTileRecursivelyAt,
  getTileRecursivelyAt,
  isPositionEmpty,
} from "~~/game/utils/layer-utils";
import { AntiCheatService } from "~~/lib/anti-cheat-service";

export const InteractionType = {
  TOOL_USE: "tool-use",
  ITEM_USE: "item-use",
  PLACE_ITEM: "place-item",
  HARVEST: "harvest",
  PLANT: "plant",
  WATER: "water",
  PICKUP: "pickup",
  TALK: "talk",
} as const;

export type InteractionType = (typeof InteractionType)[keyof typeof InteractionType];

const DIRECTION_DELTA = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export interface ResourceInteraction {
  layer: string;
  id: number[];
  crackCount?: number; // Optional since some interactions might not have this
  method: string;
  result: Array<{
    id: string;
    amount: number;
  }>;
}

const COOLDOWN_DURATION = 500;

/**
 * InteractionManager handles all interactions between the player and the game world,
 * including tool use, item placement, harvesting, and NPC interactions.
 */
export default class InteractionManager {
  private sysManager: SystemManager = SystemManager.instance
  private lastInteractionPosition: { x: number; y: number } | null = null;
  private interactionCooldowns: Map<string, number> = new Map();
  private antiCheatService = AntiCheatService.getInstance();

  // Add new property for tracking collectible item effects
  private collectibleEffects: Map<string, Phaser.GameObjects.Container> = new Map();

  constructor(
    private game: Game,
    private gridEngine: GridEngine,
  ) {
    // Set up collectible item effects when the interaction manager is created
    this.setupCollectibleItemEffects();
  }

  /**
   * Get the position in front of the player based on facing direction
   */
  public getPositionInFrontOfPlayer(): Position {
    const playerPosition = this.gridEngine.getPosition(SPRITE_ID);
    const facingDirection = this.gridEngine.getFacingDirection(SPRITE_ID);

    return this.getPositionInDirection(playerPosition, facingDirection);
  }

  private getPositionInDirection(position: Position, direction: Direction): Position {
    let targetX = position.x;
    let targetY = position.y;

    switch (direction) {
      case Direction.UP:
        targetY--;
        break;
      case Direction.DOWN:
        targetY++;
        break;
      case Direction.LEFT:
        targetX--;
        break;
      case Direction.RIGHT:
        targetX++;
        break;
    }

    return { x: targetX, y: targetY };
  }

  private findObject(tile: Position & { index: number; layer: { name: string } }): Array<LayerPosition> {
    const combined: Map<number, string> = new Map(
      CombinedBlocks.filter(block => Object.keys(block).includes(String(tile.index)))
        .flatMap(block => Object.entries(block))
        .map(([key, value]) => [parseInt(key), value as string]),
    );
    // collision tiles
    for (const tileIds of COLLISION_TILE_IDS) {
      combined.set(tileIds - 1, LayerName.COLLISION_LAYER);
    }
    const layers = new Set(combined.values());

    return this.checkTiles(tile.x, tile.y, tile.layer.name, layers, combined, new Set());
  }

  private checkTiles(
    x: number,
    y: number,
    layer: string,
    layers: Set<string>,
    combined: Map<number, string>,
    visited: Set<string>,
    positions: Array<LayerPosition> = [],
  ): Array<LayerPosition> {
    const key = `${x}:${y}`;
    if (visited.has(key)) return positions;

    visited.add(key);
    positions.push({ x, y, layer });

    const remLayers = [...layers];
    remLayers.splice(remLayers.indexOf(layer), 1);
    const allTiles = getMultipleTileRecursivelyAt({ x, y }, this.game.map, remLayers, false).filter(
      t => combined.get(t.index) === layer,
    );
    positions.push(...allTiles.map(t => ({ x: t.x, y: t.y, layer: t.layer.name })));

    if (layer === LayerName.COLLISION_LAYER && !allTiles.length) {
      return positions;
    }

    for (const [dx, dy] of DIRECTION_DELTA) {
      const nextX = x + dx;
      const nextY = y + dy;
      for (const l of layers) {
        const nextTile = getTileRecursivelyAt({ x: nextX, y: nextY }, this.game.map, l, false);
        if (nextTile && combined.get(nextTile.index) === l) {
          this.checkTiles(nextX, nextY, nextTile.layer.name, layers, combined, visited, positions);
        }
      }
    }

    return positions;
  }

  private async tryInteractTile(
    position: Position,
    interactionData: ResourceInteraction[],
    removeCollidables = true,
    eventName: keyof EventMap = "item-picked-up",
  ): Promise<boolean> {
    // Track last interaction position for XP service
    this.lastInteractionPosition = { x: position.x, y: position.y };
    for (const res of interactionData) {
      const { layer, id, method, result, crackCount } = res;
      const tile = getTileRecursivelyAt(position, this.game.map, layer, false);

      if (tile && id.includes(tile.index)) {
        // Generate items to add based on the method
        const toAdd: Item[] = [];
        if (method === "random") {
          const randomResult = Phaser.Math.RND.pick(result);
          toAdd.push(new Item(this.sysManager.materialManager.getMaterial(randomResult.id)!, randomResult.amount));
        } else if (method === "direct") {
          toAdd.push(...result.map(res => new Item(this.sysManager.materialManager.getMaterial(res.id)!, res.amount)));
        }

        const toRemove = this.findObject(tile);
        const actualTiles = toRemove.filter(value => value.layer !== LayerName.COLLISION_LAYER);

        // Handle crack effect for destructible objects
        if (crackCount) {
          if (tile.properties.crackCount) {
            tile.properties.crackCount--;
          } else {
            tile.properties.crackCount = crackCount;
          }

          if (tile.properties.crackCount !== 0) {
            actualTiles.forEach(value => {
              const targetTile = this.game.map.getTileAt(value.x, value.y, undefined, value.layer);
              if (targetTile) {
                targetTile.properties.crackCount = tile.properties.crackCount;
                this.createCrackEffect(targetTile);
              }
            });
            return true;
          }
        }

        // Try to add items to inventory
        const added = this.sysManager.inventoryManager.addItems(toAdd);
        if (!added) return false;

        // Award XP for earning items
        this.awardXPForItems(toAdd);



        // Remove tiles from map
        for (const { x, y, layer } of removeCollidables ? toRemove : actualTiles) {
          this.game.map.removeTileAt(x, y, true, true, layer);
        }

        // Remove collectible effects for this tile
        this.removeCollectibleEffects(position, layer);

        // Create pickup effects
        this.createItemPickupEffects(position, toAdd);

        // Emit the appropriate event
        EventBus.emit(eventName, {
          items: toAdd,
          position: position,
          layer,
          actualLayer: tile.layer.name,
        });
        return true;
      }
    }
    return false;
  }

  async pickupItem(): Promise<void> {
    const playerPosition = this.gridEngine.getPosition(SPRITE_ID);

    // Removed redundant pre-validation since tryInteractTile already handles all validation
    await this.tryInteractTile(playerPosition, InteractionData.pickup);
  }

  useHotbarItem(slotIndex: HotbarIndex, item: Item): void {
    if (this.gridEngine.isMoving(SPRITE_ID)) return;
    if (item.quantity <= 0) return;



    // Different behavior based on item type
    const playerPosition = this.gridEngine.getPosition(SPRITE_ID);
    const facingDirection = this.gridEngine.getFacingDirection(SPRITE_ID);
    const interactionId = `item_${item.id}_${playerPosition.x}_${playerPosition.y}`;

    if (this.isInteractionOnCooldown(interactionId)) return;
    this.setInteractionCooldown(interactionId);

    switch (item.type.category) {
      case MaterialCategory.TOOL:
        this.useToolItem(item, playerPosition, facingDirection);
        break;
      case MaterialCategory.CONSUMABLE:
        // this.useConsumableItem(item);
        break;
      case MaterialCategory.SEED:
        this.usePlaceableItem(item, slotIndex, playerPosition, facingDirection);
        break;
      default:
        break;
    }
  }

  private useToolItem(item: Item, playerPosition: Position, direction: Direction): void {
    // Get the position in front of the player
    const targetPosition = this.getPositionInDirection(playerPosition, direction);
    const animations = ["down", "left", "right", "up"];



    const animationKey = `ori-${item.id}-${direction}`;



    const player = this.game.player;
    player.disableMovement();
    player.anims.play(animationKey, true);

    player.once("animationcomplete", () => {
      this.game.time.delayedCall(200, () => {
        player.enableMovement();
        player.setTexture(SPRITE_ID, animations.indexOf(direction) * 3 + 1);
      });
    });

    this.game.time.delayedCall(150, async () => {
      if (item.id === "axe") {
        const processed =
          (await this.tryInteractTile(playerPosition, InteractionData.tools.axe)) ||
          (await this.tryInteractTile(targetPosition, InteractionData.tools.axe));

        if (processed) {
          // Axe chop successful
        }
      } else if (item.id === "pickaxe") {
        const processed =
          (await this.tryInteractTile(playerPosition, InteractionData.tools.axe)) ||
          (await this.tryInteractTile(targetPosition, InteractionData.tools.axe));

        if (processed) {
          // Mining successful
        }
      } else if (item.id === "hoe") {
        // Check if there's a grown crop at player position to harvest
        const cropAtPlayer = this.sysManager.farmingManager.getPlantedCropAt(playerPosition.x, playerPosition.y);
        if (cropAtPlayer && cropAtPlayer.growthLevel === 3) {
          // Harvest the crop
          const harvested = await this.sysManager.farmingManager.harvestCrop(playerPosition.x, playerPosition.y);
          if (harvested) {
            return;
          }
        }

        // Check for interactable crop tiles (from the interaction data)
        const processed = await this.tryInteractTile(playerPosition, InteractionData.tools.hoe);
        if (processed) {
          return;
        }

        // If no crops to harvest and no interactable tiles, create farmable tile
        if (!isPositionEmpty(this.game.map, targetPosition.x, targetPosition.y)) {
          return;
        }
        this.sysManager.farmingManager.setFarmableTile(targetPosition.x, targetPosition.y);
      }
    });

    // If no specific interaction was triggered, emit a generic tool-used event
    EventBus.emit("tool-used", {
      toolId: item.id,
      position: playerPosition,
      targetPosition: targetPosition,
    });
  }

  // private usePlaceableItem(item: Item, slotIndex: HotbarIndex, playerPosition: Position, direction: Direction): void {
  //   if (item.category === MaterialCategory.SEED) {
  //     if (!this.sysManager.farmingManager.isFarmableTile(playerPosition.x, playerPosition.y)) return;
  //     this.sysManager.farmingManager.plantSeed(item, playerPosition.x, playerPosition.y);
  //     this.sysManager.inventoryManager.removeItemFromSlot(
  //       this.sysManager.inventoryManager.toInventoryIndex(slotIndex),
  //       1,
  //     );
  //   }
  // }
  private usePlaceableItem(item: Item, slotIndex: HotbarIndex, playerPosition: Position, direction: Direction): void {
    if (item.category === MaterialCategory.SEED) {
      if (!this.sysManager.farmingManager.isFarmableTile(playerPosition.x, playerPosition.y)) return;
      this.sysManager.farmingManager.plantSeed(item, playerPosition.x, playerPosition.y);
      this.sysManager.inventoryManager.removeItemFromSlot(
        this.sysManager.inventoryManager.toInventoryIndex(slotIndex),
        1,
      );

      // Add this line to emit an event for the AI helper
      EventBus.emit("seed-planted", {
        seedId: item.id,
        position: playerPosition,
      });
    }
  }
  /**
   * Update method to be called every frame
   */
  public update(time: number, delta: number): void {
    // Handle any ongoing interactions or animations here
    // This method is intentionally left mostly empty as most interactions
    // are event-driven rather than requiring continuous updates
  }

  /**
   * Check if an interaction is currently on cooldown
   */
  private isInteractionOnCooldown(interactionId: string): boolean {
    const time = this.interactionCooldowns.get(interactionId);
    if (time && this.game.time.now >= time) {
      this.interactionCooldowns.delete(interactionId);
      return false;
    }

    return time !== undefined;
  }

  /**
   * Set a cooldown for an interaction to prevent spam
   */
  private setInteractionCooldown(interactionId: string): void {
    this.interactionCooldowns.set(interactionId, this.game.time.now + COOLDOWN_DURATION);
  }

  // /**
  //  * Create a floating text message above a position
  //  * @param position The position to show the text at
  //  * @param message The message to display
  //  * @param color The color of the text (hexadecimal)
  //  */
  // private showFloatingText(position: { x: number; y: number }, message: string, color = 0xffffff): void {
  //   // Convert tile position to world coordinates
  //   const worldX = position.x * 32 + 16; // Assuming 32x32 tiles
  //   const worldY = position.y * 32;
  //
  //   // Create the text object
  //   const text = this.game.add
  //     .text(worldX, worldY, message, {
  //       fontSize: "16px",
  //       color: `#${color.toString(16).padStart(6, "0")}`,
  //       stroke: "#000000",
  //       strokeThickness: 3,
  //       fontStyle: "bold",
  //     })
  //     .setOrigin(0.5, 1)
  //     .setDepth(1000);
  //
  //   // Animate the text floating upward and fading out
  //   this.game.tweens.add({
  //     targets: text,
  //     y: worldY - 40,
  //     alpha: 0,
  //     duration: 1500,
  //     ease: "Power2",
  //     onComplete: () => {
  //       text.destroy();
  //     },
  //   });
  // }
  //

  private createCrackEffect(targetTile: Phaser.Tilemaps.Tile): void {
    const originalX = targetTile.pixelX;

    // Create a shake animation
    this.game.tweens.add({
      targets: targetTile,
      pixelX: originalX + 2,
      yoyo: true,
      repeat: 3,
      duration: 50,
      ease: "Sine.easeInOut",
      onComplete: () => {
        // Reset position when done
        targetTile.pixelX = originalX;
      },
    });

    // Create a few particles for visual feedback
    this.createSimpleParticles(
      targetTile.getCenterX(this.game.camera),
      targetTile.getCenterY(this.game.camera),
      0x8b4513, // Brown dust color
      5,
    );
  }

  /**
   * Create visual effects for tool use
   * @param toolId The ID of the tool being used
   * @param position The position where the tool is used
   */
  private createToolUseEffect(toolId: string, position: Position): void {
    // Convert tile position to world coordinates
    const worldX = position.x * 32 + 16;
    const worldY = position.y * 32 + 16;

    // Create visual effect based on tool type
    if (toolId.includes("axe")) {
      // Axe swing effect with bronze color
      this.createSwingEffect(worldX, worldY, 0xcd7f32);
    } else if (toolId.includes("pickaxe")) {
      // Pickaxe effect with sparkles
      this.createSwingEffect(worldX, worldY, 0xc0c0c0);
      this.createSimpleParticles(worldX, worldY, 0xffff00, 10);
    } else if (toolId.includes("hoe")) {
      // Hoe effect with soil particles
      this.createSwingEffect(worldX, worldY, 0x8b4513);
      this.createSimpleParticles(worldX, worldY, 0x8b4513, 8);
    } else if (toolId.includes("water")) {
      // Water can effect with water droplets
      this.createSimpleParticles(worldX, worldY, 0x0000ff, 15);
    }

    // Play sound effect
    // this.game.sound.play(toolId + '_use');
  }

  /**
   * Create visual effects for item use
   * @param item The item being used
   * @param position The position where the item is used
   */
  private createItemUseEffect(item: Item, position: Position): void {
    // Convert tile position to world coordinates
    const worldX = position.x * 32 + 16;
    const worldY = position.y * 32 + 16;

    // Create different effects based on item type
    switch (item.type.type) {
      case MaterialCategory.SEED:
        // Seed planting effect (green particles)
        this.createParticleEffect(worldX, worldY, 0x00ff00, 5);
        break;
      case MaterialCategory.CONSUMABLE:
        // Food consumption effect (hearts or stars)
        this.createHeartEffect(worldX, worldY - 16);
        break;
      case MaterialCategory.FURNITURE:
        // Furniture placement effect (dust/construction particles)
        this.createParticleEffect(worldX, worldY, 0xcdcdcd, 8);
        break;
      default:
        // Generic item use effect
        this.createParticleEffect(worldX, worldY, 0xffffff, 3);
        break;
    }

    // Play sound effect based on item type
    // this.game.sound.play(item.type.type + '_use');
  }

  /**
   * Create a heart effect for healing/eating
   */
  private createHeartEffect(x: number, y: number): void {
    // Create a heart shape/image
    const heart = this.game.add.text(x, y, "❤", {
      fontSize: "24px",
      color: "#FF0000",
    });
    heart.setOrigin(0.5, 0.5);
    heart.setDepth(1000);

    // Animate the heart floating up
    this.game.tweens.add({
      targets: heart,
      y: y - 30,
      alpha: 0,
      scale: 1.5,
      duration: 800,
      onComplete: () => {
        heart.destroy();
      },
    });
  }

  /**
   * Consume an item (reduce quantity by 1)
   * @param item The item to consume
   */
  private consumeItem(item: Item): void {
    // Get the player's selected hotbar slot
    const selectedSlot = this.game.player.selectedHotbarSlot;
    const inventorySystem = this.sysManager.inventoryManager;

    // Decrement the item quantity
    item.quantity--;

    // If this was the last one, remove it from the slot
    if (item.quantity <= 0) {
      inventorySystem.setHotbarItem(selectedSlot, null);
    } else {
      // Update the UI
      EventBus.emit("hotbar-item-changed", {
        slotIndex: selectedSlot,
        item: item,
      });
    }

    // Notify that inventory was updated
    EventBus.emit("inventory-updated", {
      inventoryId: "player",
      action: "update",
      items: inventorySystem.getItems(),
    });
  }

  /**
   * Create a swing effect for tools
   */
  private createSwingEffect(x: number, y: number, color: number): void {
    // Create an arc shape that animates in a swing motion
    const arc = this.game.add.graphics();
    arc.lineStyle(3, color, 1);
    arc.beginPath();
    arc.arc(x, y, 20, 0, Math.PI, false);
    arc.strokePath();
    arc.setDepth(990);

    // Animate the arc
    this.game.tweens.add({
      targets: arc,
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 400,
      onComplete: () => {
        arc.destroy();
      },
    });
  }

  /**
   * Create simple particle effects - PERFORMANCE OPTIMIZED
   */
  private createSimpleParticles(x: number, y: number, color: number, count: number): void {
    // Reduced particle count for better performance
    const optimizedCount = Math.min(count, 3); // Limit to max 3 particles

    for (let i = 0; i < optimizedCount; i++) {
      // Create a small circle for each particle
      const particle = this.game.add.circle(x, y, 2, color, 0.8);
      particle.setDepth(990);

      // Simplified animation
      const angle = Math.random() * Math.PI * 2;
      const speed = 15 + Math.random() * 15; // Reduced speed range
      const velocityX = Math.cos(angle) * speed;
      const velocityY = Math.sin(angle) * speed;

      // Shorter, simpler animation
      this.game.tweens.add({
        targets: particle,
        x: x + velocityX,
        y: y + velocityY,
        alpha: 0,
        scale: 0,
        duration: 300, // Shorter duration
        onComplete: () => {
          particle.destroy();
        },
      });
    }
  }

  /**
   * Alias for createSimpleParticles for backwards compatibility
   */
  private createParticleEffect(x: number, y: number, color: number, count: number): void {
    this.createSimpleParticles(x, y, color, count);
  }

  /**
   * Set up charming effects for collectible items on the map
   */
  private setupCollectibleItemEffects(): void {
    // Get all pickup-able tile IDs from the interaction data
    const pickupTileIds = InteractionData.pickup.flatMap(pickup => pickup.id);

    // Create effects for existing collectible items on the map
    this.game.time.delayedCall(100, () => {
      this.createCollectibleItemEffects(pickupTileIds);
    });
  }

  /**
   * Create charming visual effects for collectible items on the map
   */
  private createCollectibleItemEffects(tileIds: number[]): void {
    if (!this.game.map) return;

    // Go through all layers and find collectible items
    this.game.map.layers.forEach(layer => {
      if (layer.tilemapLayer) {
        layer.tilemapLayer.forEachTile((tile: Phaser.Tilemaps.Tile) => {
          if (tile && tileIds.includes(tile.index)) {
            this.addCharmingEffectsToTile(tile);
          }
        });
      }
    });
  }

  /**
   * Add charming effects to a specific collectible tile - DISABLED FOR PERFORMANCE
   */
  private addCharmingEffectsToTile(tile: Phaser.Tilemaps.Tile): void {
    // DISABLED: Charming effects removed to improve gameplay performance
    // Background magical effects were causing performance issues
    return;

    /* ORIGINAL CODE COMMENTED OUT FOR PERFORMANCE:
    const worldX = tile.getCenterX(this.game.cameras.main) * 3; // Account for map scale
    const worldY = tile.getCenterY(this.game.cameras.main) * 3;
    const effectKey = `${tile.x}_${tile.y}_${tile.layer.name}`;

    // Skip if we already have effects for this tile
    if (this.collectibleEffects.has(effectKey)) return;

    // Create container for all effects
    const effectContainer = this.game.add.container(worldX, worldY);
    effectContainer.setDepth(1000);

    // 1. Gentle floating animation
    this.game.tweens.add({
      targets: effectContainer,
      y: worldY - 8,
      duration: 2000 + Math.random() * 1000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1
    });

    // 2. Subtle glow effect
    const glow = this.game.add.circle(0, 0, 20, 0xFFD700, 0.1);
    this.game.tweens.add({
      targets: glow,
      scaleX: 1.2,
      scaleY: 1.2,
      alpha: 0.2,
      duration: 1500,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1
    });
    effectContainer.add(glow);

    // 3. Sparkles around the item
    for (let i = 0; i < 3; i++) {
      const sparkle = this.game.add.text(0, 0, '✨', {
        fontSize: '12px',
        color: '#FFD700'
      });
      sparkle.setOrigin(0.5, 0.5);
      sparkle.setAlpha(0.7);
      
      // Position sparkles in a circle around the item
      const angle = (i / 3) * Math.PI * 2;
      const radius = 25;
      sparkle.x = Math.cos(angle) * radius;
      sparkle.y = Math.sin(angle) * radius;
      
      // Add rotating motion to sparkles
      this.game.tweens.add({
        targets: sparkle,
        rotation: Math.PI * 2,
        duration: 8000 + (i * 1000),
        ease: 'Linear',
        repeat: -1
      });

      // Add twinkling effect
      this.game.tweens.add({
        targets: sparkle,
        alpha: 0.3,
        scale: 0.8,
        duration: 1000 + (i * 300),
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1
      });

      effectContainer.add(sparkle);
    }

    // 4. Add gentle pulsing aura
    const aura = this.game.add.circle(0, 0, 30, 0x00FF80, 0.05);
    this.game.tweens.add({
      targets: aura,
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0.1,
      duration: 3000,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1
    });
    effectContainer.add(aura);

    // Store the effect container
    this.collectibleEffects.set(effectKey, effectContainer);
    */
  }

  /**
   * Remove effects for a picked up item
   */
  private removeCollectibleEffects(position: Position, layer: string): void {
    const effectKey = `${position.x}_${position.y}_${layer}`;
    const effectContainer = this.collectibleEffects.get(effectKey);

    if (effectContainer) {
      // Create a pickup animation before destroying
      this.game.tweens.add({
        targets: effectContainer,
        scaleX: 1.5,
        scaleY: 1.5,
        alpha: 0,
        y: effectContainer.y - 30,
        duration: 500,
        ease: "Power2",
        onComplete: () => {
          effectContainer.destroy();
        },
      });

      this.collectibleEffects.delete(effectKey);
    }
  }

  /**
   * Create magical pickup effects when an item is collected - SIMPLIFIED FOR PERFORMANCE
   */
  private createItemPickupEffects(position: Position, items: Item[]): void {
    const worldX = position.x * 32 * 3 + 48; // Account for tile size and map scale
    const worldY = position.y * 32 * 3 + 48;

    // Play pickup sound when items are collected
    SoundManager.getInstance().playPickupSound();

    // SIMPLIFIED: Only show minimal pickup effects for performance
    // 1. Create simple burst of sparkles (reduced count)
    this.createSimpleMagicalBurst(worldX, worldY);

    // 2. Show floating text with item name (if needed)
    if (items.length > 0) {
      this.createFloatingItemText(worldX, worldY, items);
    }

    // Skip other heavy effects for performance
  }

  /**
   * Create a simplified magical burst effect - PERFORMANCE OPTIMIZED
   */
  private createSimpleMagicalBurst(x: number, y: number): void {
    // Reduced burst count for performance
    const burstCount = 4; // Reduced from 12
    const symbols = ["✨", "⭐"]; // Reduced symbol variety

    for (let i = 0; i < burstCount; i++) {
      const symbol = Phaser.Math.RND.pick(symbols);
      const burst = this.game.add.text(x, y, symbol, {
        fontSize: "14px", // Slightly smaller
        color: "#FFD700",
      });
      burst.setOrigin(0.5, 0.5);
      burst.setDepth(1001);

      const angle = (i / burstCount) * Math.PI * 2;
      const speed = 40; // Reduced from variable speed
      const targetX = x + Math.cos(angle) * speed;
      const targetY = y + Math.sin(angle) * speed;

      this.game.tweens.add({
        targets: burst,
        x: targetX,
        y: targetY,
        scaleX: 0.5, // Less dramatic scaling
        scaleY: 0.5,
        alpha: 0,
        duration: 600, // Shorter duration
        ease: "Power2",
        onComplete: () => burst.destroy(),
      });
    }
  }

  /**
   * Create floating text showing what item was picked up
   */
  private createFloatingItemText(x: number, y: number, items: Item[]): void {
    const item = items[0];
    const text = items.length === 1 ? `+${item.quantity} ${item.name}` : `+${items.length} Items`;

    const floatingText = this.game.add.text(x, y, text, {
      fontSize: "18px",
      color: "#00FF80",
      fontStyle: "bold",
      stroke: "#000000",
      strokeThickness: 3,
    });
    floatingText.setOrigin(0.5, 0.5);
    floatingText.setDepth(1002);

    this.game.tweens.add({
      targets: floatingText,
      y: y - 60,
      alpha: 0,
      scaleX: 1.2,
      scaleY: 1.2,
      duration: 1500,
      ease: "Power2",
      onComplete: () => floatingText.destroy(),
    });
  }

  /**
   * Create a visual sound wave effect
   */
  private createSoundWaveEffect(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      const wave = this.game.add.circle(x, y, 10, 0xffffff, 0.3);
      wave.setDepth(999);

      this.game.tweens.add({
        targets: wave,
        scaleX: 3 + i * 0.5,
        scaleY: 3 + i * 0.5,
        alpha: 0,
        duration: 600 + i * 100,
        delay: i * 100,
        ease: "Power2",
        onComplete: () => wave.destroy(),
      });
    }
  }

  /**
   * Create particles that flow upward when items are collected - DISABLED FOR PERFORMANCE
   */
  private createCollectionParticles(x: number, y: number, item: Item): void {
    // DISABLED: Heavy particle effects removed to improve gameplay performance
    return;

    /* ORIGINAL CODE COMMENTED OUT FOR PERFORMANCE:
    // Choose particle color based on item type
    let particleColor = 0xFFD700; // Default gold
    switch (item.category) {
      case MaterialCategory.CONSUMABLE:
        particleColor = 0x00FF00; // Green for food
        break;
      case MaterialCategory.RESOURCE:
        particleColor = 0x8B4513; // Brown for resources
        break;
      case MaterialCategory.SEED:
        particleColor = 0x90EE90; // Light green for seeds
        break;
      case MaterialCategory.TOOL:
        particleColor = 0xC0C0C0; // Silver for tools
        break;
    }

    for (let i = 0; i < 8; i++) {
      const particle = this.game.add.circle(
        x + (Math.random() - 0.5) * 20,
        y + (Math.random() - 0.5) * 20,
        3,
        particleColor,
        0.8
      );
      particle.setDepth(1000);
      
      this.game.tweens.add({
        targets: particle,
        y: y - 80 - (Math.random() * 40),
        x: particle.x + (Math.random() - 0.5) * 30,
        alpha: 0,
        scaleX: 0.3,
        scaleY: 0.3,
        duration: 1000 + (Math.random() * 500),
        ease: 'Power2',
        onComplete: () => particle.destroy()
      });
    }
    */
  }

  /**
   * Award XP for earning items using the new XP service
   */
  private async awardXPForItems(items: Item[]): Promise<void> {
    const { publicKey } = (window as any).useWallet?.() || {};
    const address = publicKey?.toString();
    
    if (!address) return;

    // Import XP service dynamically to avoid circular imports
    const { xpService } = await import('~~/lib/xp-service');
    
    // Award XP for each item picked up
    for (const item of items) {
      try {
        const reward = await xpService.awardPickupXP(
          address,
          item.id || item.name,
          item.quantity || 1,
          item.rarity || 'common',
          this.lastInteractionPosition?.x,
          this.lastInteractionPosition?.y
        );

        if (reward) {
          // Emit enhanced event with database-sourced XP data
          EventBus.emit('xp-gained', {
            xpGained: reward.xp_awarded,
            newTotalXP: reward.new_total_xp,
            newLevel: reward.new_level,
            levelUp: reward.level_up,
            rewards: reward.rewards,
            items: [item]
          });

          // Emit level up event if applicable
          if (reward.level_up) {
            EventBus.emit('level-up', {
              newLevel: reward.new_level,
              rewards: reward.rewards,
              previousLevel: reward.new_level - 1
            });
          }
        }
      } catch (error) {
        console.error('Error awarding pickup XP:', error);
        // Fallback to old system if new XP service fails
        this.fallbackAwardXP(item);
      }
    }
  }

  /**
   * Fallback XP system (localStorage-based) if database XP service fails
   */
  private fallbackAwardXP(item: Item): void {
    const { publicKey } = (window as any).useWallet?.() || {};
    const address = publicKey?.toString();
    
    if (!address) return;

    // Base XP per item (reduced since this is fallback)
    let itemXP = 3;
    
    // Bonus XP for rare items
    if (item.rarity === 'rare') itemXP += 5;
    else if (item.rarity === 'epic') itemXP += 10;
    else if (item.rarity === 'legendary') itemXP += 25;
    
    const totalXP = itemXP * (item.quantity || 1);

    if (totalXP > 0) {
      // Get current XP from localStorage
      const currentXP = parseInt(localStorage.getItem(`greenwhistle_player_exp_${address}`) || '0', 10);
      const newXP = currentXP + totalXP;
      
      // Save new XP to localStorage
      localStorage.setItem(`greenwhistle_player_exp_${address}`, newXP.toString());
      
      // Calculate new level (simplified)
      const newLevel = Math.floor(newXP / 1000) + 1;
      localStorage.setItem(`greenwhistle_player_level_${address}`, newLevel.toString());
      
      // Emit event to update UI
      EventBus.emit('xp-gained', {
        xpGained: totalXP,
        newTotalXP: newXP,
        newLevel: newLevel,
        levelUp: false,
        rewards: {},
        items: [item]
      });
    }
  }

  /**
   * Clean up resources when the manager is destroyed
   */
  destroy(): void {
    // Clean up collectible effects
    this.collectibleEffects.forEach(container => {
      container.destroy();
    });
    this.collectibleEffects.clear();

    // Clear cooldowns
    this.interactionCooldowns.clear();
  }
}
