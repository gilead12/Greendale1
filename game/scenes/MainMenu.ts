import { EventBus } from "../EventBus";
import SystemManager from "../SystemManager";
import { GameSave } from "../managers/SaveManager";
import SoundManager from "../managers/SoundManager";
import { isMobileOrTablet } from "../../lib/mobile-detection";

import { GameObjects, Scene } from "phaser";
import { SCREEN_WIDTH } from "~~/game/config";
import { SPRITE_ID } from "~~/game/entities/Player";

// Global function to hide the loading screen
declare global {
  interface Window {
    hideGlobalLoader?: () => void;
  }
}

export class MainMenu extends Scene {
  logo!: GameObjects.Image;
  playButton!: GameObjects.Sprite | GameObjects.Text | GameObjects.Image;
  aboutButton!: GameObjects.Image;
  borderBox!: GameObjects.Image;
  darkBorderBox!: GameObjects.Graphics;
  descriptionText!: GameObjects.Text;
  backgroundLayers!: GameObjects.Graphics[];
  
  // Social media icons references for responsive updates
  private socialIcons: GameObjects.Image[] = [];
  private socialIconBackgrounds: GameObjects.Graphics[] = [];
  
  // Terms text references for responsive updates
  private termsStaticText!: GameObjects.Text;
  private termsLink!: GameObjects.Text;
  private termsUnderline!: GameObjects.Graphics;

  // Loading elements
  private loadingCircle!: GameObjects.Arc;
  private loadingText!: GameObjects.Text;
  private errorText!: GameObjects.Text;
  private tryAgainButton!: GameObjects.Text;
  private mobileWarningText!: GameObjects.Text;
  private mobileWarningBox!: GameObjects.Graphics;
  private mobileWarningLogo!: GameObjects.Image;
  private isLoading = false;

  constructor() {
    super("MainMenu");
  }

  preload() {
    // Load background image from public folder
    this.load.image("greendale-bg", "/background.png");

    // Load logo image from public directory
    this.load.image("logo", "/logo.png");
    
    // Load play button image
    this.load.image("play-button", "/Play.png");
    
    // Load about button image
    this.load.image("about-button", "/about.png");
    
    // Load wooden border image
    this.load.image("wood-border", "/wood-border.png");
    
    // Load social media icons
    this.load.image("telegram-icon", "/telegram.png");
    this.load.image("discord-icon", "/Discord.png");
    this.load.image("x-icon", "/X.png");
    
    // Load all game assets (moved from Preloader)
    this.load.setPath("assets");

    this.load.tilemapTiledJSON("map", "/maps/albion.json");
    this.load.image("tiles", "/tilesets/albion_tileset.png");
    this.load.spritesheet(SPRITE_ID, "/player/player_movement.png", {
      frameWidth: 32,
      frameHeight: 32,
    });
    this.load.spritesheet("ori_actions", "/player/player_actions.png", {
      frameWidth: 32,
      frameHeight: 32,
    });

    // Load HUD assets
    this.load.image("heart-full", "/ui/heart-full.png");
    this.load.image("heart-empty", "/ui/heart-empty.png");
    this.load.image("hotbar", "/ui/hotbar.png");
    this.load.image("inventory", "/ui/inventory.png");

    // Load all item icons
    this.loadAllIcons();

    // Load system resources
    SystemManager.instance.loadResources();

    // Initialize SoundManager and load sounds
    SoundManager.getInstance().initialize(this.game);
    SoundManager.getInstance().loadSounds(this);

  }

  create() {


    // Get actual screen dimensions for responsive positioning
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Set the background image as the scene background
    this.add.image(centerX, centerY, "greendale-bg")
      .setDisplaySize(this.scale.width, this.scale.height)
      .setDepth(-10);

    // Create sophisticated layered background effects
    this.createLayeredBackground();

    // IMPORTANT: Ensure Phaser scene background is completely transparent
    this.cameras.main.setBackgroundColor("rgba(0, 0, 0, 0)");

    // Force canvas transparency immediately
    if (this.sys.canvas) {
      this.sys.canvas.style.backgroundColor = "transparent !important";
      this.sys.canvas.style.background = "transparent !important";
    }

    this.initializeDefaultCursor();

    this.createSocialMediaIcons();
    this.createMainTitle(centerX, centerY);
    this.createBorderBox(centerX, centerY);
    this.createDarkBorderBox(centerX, centerY);
    this.createDescriptionText(centerX, centerY);
    this.createAboutButton(centerX, centerY);
    this.createPlayButton(centerX, centerY);
    this.createTermsText(centerX, centerY);

    // Create loading elements (initially hidden)
    this.createLoadingElements();

    // Create animations (moved from Preloader)
    this.createAnimations();

    // Hide the global HTML loader now that the game UI is ready
    this.time.delayedCall(100, () => {
      if (typeof window !== "undefined" && window.hideGlobalLoader) {
        window.hideGlobalLoader();
      }
    });

    // Add responsive resize handler
    this.scale.on('resize', this.handleResize, this);



    // MainMenu scene verified working - test text removed

    EventBus.emit("current-scene-ready", { scene: this });
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    // Recalculate responsive dimensions when screen size changes
    const centerX = gameSize.width / 2;
    const centerY = gameSize.height / 2;
    const screenWidth = gameSize.width;
    const screenHeight = gameSize.height;

    // Update logo position and scale
    if (this.logo) {
      const borderCenterY = centerY + 80;
      
      let logoScale: number;
      let logoYOffset: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        logoScale = screenHeight <= 568 ? 0.12 : 0.15;
        logoYOffset = -150;
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        logoScale = screenHeight <= 640 ? 0.13 : 0.16;
        logoYOffset = -160;
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        logoScale = screenHeight <= 667 ? 0.14 : 0.17;
        logoYOffset = -165;
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        logoScale = screenHeight <= 851 ? 0.15 : 0.18;
        logoYOffset = -170;
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        logoScale = screenHeight <= 896 ? 0.16 : 0.19;
        logoYOffset = -175;
      } else if (screenWidth <= 430) {
        // Google Pixel 9a, mid-range devices
        logoScale = screenHeight <= 932 ? 0.16 : 0.19;
        logoYOffset = -175;
      } else if (screenWidth <= 450) {
        // OnePlus 13, modern Android flagships
        logoScale = screenHeight <= 950 ? 0.17 : 0.2;
        logoYOffset = -180;
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        logoScale = screenHeight <= 600 ? 0.15 : 0.2;
        logoYOffset = -200; // Move logo down by 100px from original position
      } else if (screenWidth <= 520) {
        // Samsung Galaxy S25 Ultra, large Android flagships
        logoScale = screenHeight <= 1100 ? 0.18 : 0.21;
        logoYOffset = -185;
      } else if (screenWidth <= 550) {
        // iPhone 16 Pro Max, large iPhone flagships
        logoScale = screenHeight <= 1200 ? 0.19 : 0.22;
        logoYOffset = -190;
      } else if (screenWidth <= 600) {
        // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
        logoScale = screenHeight <= 800 ? 0.2 : 0.25;
        logoYOffset = -220;
      } else if (screenWidth <= 640) {
        // iPad Mini (7.9-inch), small Android tablets
        logoScale = screenHeight <= 900 ? 0.22 : 0.27;
        logoYOffset = -230;
      } else if (screenWidth <= 720) {
        // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
        logoScale = screenHeight <= 900 ? 0.22 : 0.26;
        logoYOffset = -240;
      } else if (screenWidth <= 768) {
        // iPad Mini (8.3-inch), standard tablets (8-inch)
        logoScale = screenHeight <= 1024 ? 0.25 : 0.3;
        logoYOffset = -250;
      } else if (screenWidth <= 800) {
        // iPad (9th gen), Samsung Galaxy Tab S6 Lite
        logoScale = screenHeight <= 1080 ? 0.26 : 0.31;
        logoYOffset = -255;
      } else if (screenWidth <= 820) {
        // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
        logoScale = screenHeight <= 1180 ? 0.28 : 0.33;
        logoYOffset = -260;
      } else if (screenWidth <= 834) {
        // iPad Pro 11", iPad Air 10.9"
        logoScale = screenHeight <= 1194 ? 0.29 : 0.34;
        logoYOffset = -265;
      } else if (screenWidth <= 900) {
        // iPad Pro 12.9" (portrait), large Android tablets
        logoScale = screenHeight <= 1200 ? 0.31 : 0.36;
        logoYOffset = -270;
      } else if (screenWidth <= 1024) {
        // iPad Pro 12.9" (landscape), large tablets
        logoScale = screenHeight <= 1366 ? 0.32 : 0.37;
        logoYOffset = -280;
      } else if (screenWidth <= 1080) {
        // Large Android tablets, Samsung Galaxy Tab S8 Ultra
        logoScale = screenHeight <= 1400 ? 0.33 : 0.38;
        logoYOffset = -285;
      } else if (screenWidth <= 1280) {
        // Large tablets, small laptops
        logoScale = screenHeight <= 800 ? 0.35 : 0.4;
        logoYOffset = -300;
      } else if (screenWidth <= 1440) {
        // Desktop
        logoScale = screenHeight <= 900 ? 0.4 : 0.45;
        logoYOffset = -320;
      } else {
        // Large Desktop
        logoScale = screenHeight <= 900 ? 0.45 : 0.5;
        logoYOffset = -340;
      }
      
      this.logo.setPosition(centerX, borderCenterY + logoYOffset);
      this.logo.setScale(logoScale);
    }

    // Update border box position and size
    if (this.borderBox) {
      const borderCenterY = centerY + 80;
      this.borderBox.setPosition(centerX, borderCenterY);
      
      let borderWidth: number;
      let borderHeight: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        borderWidth = Math.min(screenWidth * 0.95, 300);
        borderHeight = Math.min(screenHeight * 0.5, 280);
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        borderWidth = Math.min(screenWidth * 0.94, 340);
        borderHeight = Math.min(screenHeight * 0.52, 320);
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        borderWidth = Math.min(screenWidth * 0.93, 350);
        borderHeight = Math.min(screenHeight * 0.53, 330);
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        borderWidth = Math.min(screenWidth * 0.92, 360);
        borderHeight = Math.min(screenHeight * 0.54, 340);
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        borderWidth = Math.min(screenWidth * 0.91, 380);
        borderHeight = Math.min(screenHeight * 0.55, 350);
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        borderWidth = Math.min(screenWidth * 0.92, 400);
        borderHeight = Math.min(screenHeight * 0.55, 350);
      } else if (screenWidth <= 600) {
        // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
        borderWidth = Math.min(screenWidth * 0.9, 450);
        borderHeight = Math.min(screenHeight * 0.58, 400);
      } else if (screenWidth <= 640) {
        // iPad Mini (7.9-inch), small Android tablets
        borderWidth = Math.min(screenWidth * 0.88, 480);
        borderHeight = Math.min(screenHeight * 0.6, 420);
      } else if (screenWidth <= 720) {
        // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
        borderWidth = Math.min(screenWidth * 0.86, 520);
        borderHeight = Math.min(screenHeight * 0.62, 450);
      } else if (screenWidth <= 768) {
        // iPad Mini (8.3-inch), standard tablets (8-inch)
        borderWidth = Math.min(screenWidth * 0.85, 550);
        borderHeight = Math.min(screenHeight * 0.63, 480);
      } else if (screenWidth <= 800) {
        // iPad (9th gen), Samsung Galaxy Tab S6 Lite
        borderWidth = Math.min(screenWidth * 0.84, 580);
        borderHeight = Math.min(screenHeight * 0.64, 500);
      } else if (screenWidth <= 820) {
        // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
        borderWidth = Math.min(screenWidth * 0.83, 600);
        borderHeight = Math.min(screenHeight * 0.65, 520);
      } else if (screenWidth <= 834) {
        // iPad Pro 11", iPad Air 10.9"
        borderWidth = Math.min(screenWidth * 0.82, 620);
        borderHeight = Math.min(screenHeight * 0.66, 540);
      } else if (screenWidth <= 900) {
        // iPad Pro 12.9" (portrait), large Android tablets
        borderWidth = Math.min(screenWidth * 0.81, 650);
        borderHeight = Math.min(screenHeight * 0.67, 560);
      } else if (screenWidth <= 1024) {
        // iPad Pro 12.9" (landscape), large tablets
        borderWidth = Math.min(screenWidth * 0.8, 680);
        borderHeight = Math.min(screenHeight * 0.68, 580);
      } else if (screenWidth <= 1080) {
        // Large Android tablets, Samsung Galaxy Tab S8 Ultra
        borderWidth = Math.min(screenWidth * 0.79, 700);
        borderHeight = Math.min(screenHeight * 0.69, 600);
      } else if (screenWidth <= 1280) {
        // Large tablets, small laptops
        borderWidth = Math.min(screenWidth * 0.78, 720);
        borderHeight = Math.min(screenHeight * 0.7, 620);
      } else if (screenWidth <= 1440) {
        // Desktop
        borderWidth = 600;
        borderHeight = 600;
      } else {
        // Large Desktop
        borderWidth = Math.min(screenWidth * 0.72, 800);
        borderHeight = Math.min(screenHeight * 0.75, 700);
      }
      
      this.borderBox.setDisplaySize(borderWidth, borderHeight);
    }

    // Update dark border box
    if (this.darkBorderBox) {
      const borderCenterY = centerY + 80;
      this.darkBorderBox.clear();
      
      let borderWidth: number;
      let borderHeight: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        borderWidth = Math.min(screenWidth * 0.95, 300);
        borderHeight = Math.min(screenHeight * 0.5, 280);
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        borderWidth = Math.min(screenWidth * 0.94, 340);
        borderHeight = Math.min(screenHeight * 0.52, 320);
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        borderWidth = Math.min(screenWidth * 0.93, 350);
        borderHeight = Math.min(screenHeight * 0.53, 330);
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        borderWidth = Math.min(screenWidth * 0.92, 360);
        borderHeight = Math.min(screenHeight * 0.54, 340);
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        borderWidth = Math.min(screenWidth * 0.91, 380);
        borderHeight = Math.min(screenHeight * 0.55, 350);
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        borderWidth = Math.min(screenWidth * 0.92, 400);
        borderHeight = Math.min(screenHeight * 0.55, 350);
      } else if (screenWidth <= 600) {
        // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
        borderWidth = Math.min(screenWidth * 0.9, 450);
        borderHeight = Math.min(screenHeight * 0.58, 400);
      } else if (screenWidth <= 640) {
        // iPad Mini (7.9-inch), small Android tablets
        borderWidth = Math.min(screenWidth * 0.88, 480);
        borderHeight = Math.min(screenHeight * 0.6, 420);
      } else if (screenWidth <= 720) {
        // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
        borderWidth = Math.min(screenWidth * 0.86, 520);
        borderHeight = Math.min(screenHeight * 0.62, 450);
      } else if (screenWidth <= 768) {
        // iPad Mini (8.3-inch), standard tablets (8-inch)
        borderWidth = Math.min(screenWidth * 0.85, 550);
        borderHeight = Math.min(screenHeight * 0.63, 480);
      } else if (screenWidth <= 800) {
        // iPad (9th gen), Samsung Galaxy Tab S6 Lite
        borderWidth = Math.min(screenWidth * 0.84, 580);
        borderHeight = Math.min(screenHeight * 0.64, 500);
      } else if (screenWidth <= 820) {
        // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
        borderWidth = Math.min(screenWidth * 0.83, 600);
        borderHeight = Math.min(screenHeight * 0.65, 520);
      } else if (screenWidth <= 834) {
        // iPad Pro 11", iPad Air 10.9"
        borderWidth = Math.min(screenWidth * 0.82, 620);
        borderHeight = Math.min(screenHeight * 0.66, 540);
      } else if (screenWidth <= 900) {
        // iPad Pro 12.9" (portrait), large Android tablets
        borderWidth = Math.min(screenWidth * 0.81, 650);
        borderHeight = Math.min(screenHeight * 0.67, 560);
      } else if (screenWidth <= 1024) {
        // iPad Pro 12.9" (landscape), large tablets
        borderWidth = Math.min(screenWidth * 0.8, 680);
        borderHeight = Math.min(screenHeight * 0.68, 580);
      } else if (screenWidth <= 1080) {
        // Large Android tablets, Samsung Galaxy Tab S8 Ultra
        borderWidth = Math.min(screenWidth * 0.79, 700);
        borderHeight = Math.min(screenHeight * 0.69, 600);
      } else if (screenWidth <= 1280) {
        // Large tablets, small laptops
        borderWidth = Math.min(screenWidth * 0.78, 720);
        borderHeight = Math.min(screenHeight * 0.7, 620);
      } else if (screenWidth <= 1440) {
        // Desktop
        borderWidth = 500;
        borderHeight = 500;
      } else {
        // Large Desktop
        borderWidth = 600;
        borderHeight = 600;
      }
      
      // Fill with dark brown background
      this.darkBorderBox.fillStyle(0x3D2817, 1); // Dark brown color
      this.darkBorderBox.fillRoundedRect(
        centerX - borderWidth / 2, 
        borderCenterY - borderHeight / 2, 
        borderWidth, 
        borderHeight, 
        15
      );
    }

    // Update description text
    if (this.descriptionText) {
      const borderCenterY = centerY + 80;
      
      let fontSize: string;
      let wordWrapWidth: number;
      let descriptionYOffset: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        fontSize = "10px";
        wordWrapWidth = Math.min(screenWidth * 0.85, 270);
        descriptionYOffset = -70; // Move up from -60 to -70
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        fontSize = "11px";
        wordWrapWidth = Math.min(screenWidth * 0.83, 300);
        descriptionYOffset = -65; // Move up from -55 to -65
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        fontSize = "11px";
        wordWrapWidth = Math.min(screenWidth * 0.82, 310);
        descriptionYOffset = -60; // Move up from -50 to -60
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        fontSize = "12px";
        wordWrapWidth = Math.min(screenWidth * 0.81, 320);
        descriptionYOffset = -55; // Move up from -45 to -55
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        fontSize = "12px";
        wordWrapWidth = Math.min(screenWidth * 0.8, 330);
        descriptionYOffset = -50; // Move up from -40 to -50
      } else if (screenWidth <= 430) {
        // Google Pixel 9a, mid-range devices
        fontSize = "12px";
        wordWrapWidth = Math.min(screenWidth * 0.8, 340);
        descriptionYOffset = -48; // Optimized for Pixel 9a
      } else if (screenWidth <= 450) {
        // OnePlus 13, modern Android flagships
        fontSize = "13px";
        wordWrapWidth = Math.min(screenWidth * 0.79, 350);
        descriptionYOffset = -45; // Optimized for OnePlus 13
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        fontSize = "12px";
        wordWrapWidth = Math.min(screenWidth * 0.8, 350);
        descriptionYOffset = -45; // Move up from -35 to -45
      } else if (screenWidth <= 520) {
        // Samsung Galaxy S25 Ultra, large Android flagships
        fontSize = "13px";
        wordWrapWidth = Math.min(screenWidth * 0.78, 380);
        descriptionYOffset = -42; // Optimized for Galaxy S25 Ultra
      } else if (screenWidth <= 550) {
        // iPhone 16 Pro Max, large iPhone flagships
        fontSize = "13px";
        wordWrapWidth = Math.min(screenWidth * 0.77, 390);
        descriptionYOffset = -40; // Optimized for iPhone 16 Pro Max
      } else if (screenWidth <= 600) {
        // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
        fontSize = "13px";
        wordWrapWidth = Math.min(screenWidth * 0.65, 380);
        descriptionYOffset = -40; // Optimized for small tablets
      } else if (screenWidth <= 640) {
        // iPad Mini (7.9-inch), small Android tablets
        fontSize = "14px";
        wordWrapWidth = Math.min(screenWidth * 0.63, 400);
        descriptionYOffset = -38; // Optimized for iPad Mini
      } else if (screenWidth <= 720) {
        // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
        fontSize = "14px";
        wordWrapWidth = Math.min(screenWidth * 0.61, 420);
        descriptionYOffset = -35; // Optimized for Z Fold 7 unfolded
      } else if (screenWidth <= 768) {
        // iPad Mini (8.3-inch), standard tablets (8-inch)
        fontSize = "14px";
        wordWrapWidth = Math.min(screenWidth * 0.6, 440);
        descriptionYOffset = -35; // Optimized for iPad Mini
      } else if (screenWidth <= 800) {
        // iPad (9th gen), Samsung Galaxy Tab S6 Lite
        fontSize = "15px";
        wordWrapWidth = Math.min(screenWidth * 0.58, 460);
        descriptionYOffset = -32; // Optimized for iPad 9th gen
      } else if (screenWidth <= 820) {
        // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
        fontSize = "15px";
        wordWrapWidth = Math.min(screenWidth * 0.57, 480);
        descriptionYOffset = -30; // Optimized for iPad Air
      } else if (screenWidth <= 834) {
        // iPad Pro 11", iPad Air 10.9"
        fontSize = "15px";
        wordWrapWidth = Math.min(screenWidth * 0.56, 500);
        descriptionYOffset = -30; // Optimized for iPad Pro 11"
      } else if (screenWidth <= 900) {
        // iPad Pro 12.9" (portrait), large Android tablets
        fontSize = "16px";
        wordWrapWidth = Math.min(screenWidth * 0.55, 520);
        descriptionYOffset = -28; // Optimized for iPad Pro 12.9" portrait
      } else if (screenWidth <= 1024) {
        // iPad Pro 12.9" (landscape), large tablets
        fontSize = "16px";
        wordWrapWidth = Math.min(screenWidth * 0.54, 540);
        descriptionYOffset = -25; // Optimized for iPad Pro 12.9" landscape
      } else if (screenWidth <= 1080) {
        // Large Android tablets, Samsung Galaxy Tab S8 Ultra
        fontSize = "16px";
        wordWrapWidth = Math.min(screenWidth * 0.53, 560);
        descriptionYOffset = -23; // Optimized for large Android tablets
      } else if (screenWidth <= 1280) {
        // Large tablets, small laptops
        fontSize = "16px";
        wordWrapWidth = Math.min(screenWidth * 0.52, 580);
        descriptionYOffset = -20; // Optimized for large tablets
      } else if (screenWidth <= 1440) {
        // Desktop
        fontSize = "15px";
        wordWrapWidth = 400;
        descriptionYOffset = -80; // Original position
      } else {
        // Large Desktop
        fontSize = "16px";
        wordWrapWidth = 450;
        descriptionYOffset = -80; // Original position
      }
      
      this.descriptionText.setPosition(centerX, borderCenterY + descriptionYOffset);
      this.descriptionText.setStyle({ fontSize, wordWrap: { width: wordWrapWidth } });
    }

    // Update button positions and sizes
    if (this.playButton) {
      const borderCenterY = centerY + 80;
      
      let buttonWidth: number;
      let buttonHeight: number;
      let buttonYOffset: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        buttonWidth = 140;
        buttonHeight = 40;
        buttonYOffset = 95; // Move up from 110 to 95
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        buttonWidth = 145;
        buttonHeight = 42;
        buttonYOffset = 97; // Move up from 110 to 97
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        buttonWidth = 150;
        buttonHeight = 43;
        buttonYOffset = 98; // Move up from 110 to 98
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        buttonWidth = 155;
        buttonHeight = 44;
        buttonYOffset = 99; // Move up from 110 to 99
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        buttonWidth = 160;
        buttonHeight = 45;
        buttonYOffset = 100; // Move up from 110 to 100
      } else if (screenWidth <= 430) {
        // Google Pixel 9a, mid-range devices
        buttonWidth = 162;
        buttonHeight = 46;
        buttonYOffset = 101; // Optimized for Pixel 9a
      } else if (screenWidth <= 450) {
        // OnePlus 13, modern Android flagships
        buttonWidth = 165;
        buttonHeight = 47;
        buttonYOffset = 102; // Optimized for OnePlus 13
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        buttonWidth = 160;
        buttonHeight = 45;
        buttonYOffset = 100; // Move up from 110 to 100
      } else if (screenWidth <= 520) {
        // Samsung Galaxy S25 Ultra, large Android flagships
        buttonWidth = 170;
        buttonHeight = 48;
        buttonYOffset = 103; // Optimized for Galaxy S25 Ultra
      } else if (screenWidth <= 550) {
        // iPhone 16 Pro Max, large iPhone flagships
        buttonWidth = 175;
        buttonHeight = 49;
        buttonYOffset = 104; // Optimized for iPhone 16 Pro Max
      } else if (screenWidth <= 600) {
        // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
        buttonWidth = 180;
        buttonHeight = 50;
        buttonYOffset = 105; // Move up from 110 to 105
      } else if (screenWidth <= 720) {
        // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
        buttonWidth = 190;
        buttonHeight = 52;
        buttonYOffset = 108; // Optimized for Z Fold 7 unfolded
      } else if (screenWidth <= 768) {
        // iPad Mini, standard tablets (8-inch)
        buttonWidth = 200;
        buttonHeight = 55;
        buttonYOffset = 110; // Move up from 120 to 110
      } else if (screenWidth <= 820) {
        // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
        buttonWidth = 210;
        buttonHeight = 58;
        buttonYOffset = 115; // Move up from 125 to 115
      } else if (screenWidth <= 834) {
        // iPad Pro 11", iPad Air 10.9"
        buttonWidth = 215;
        buttonHeight = 60;
        buttonYOffset = 118; // Move up from 128 to 118
      } else if (screenWidth <= 1024) {
        // iPad Pro 12.9", large tablets
        buttonWidth = 220;
        buttonHeight = 62;
        buttonYOffset = 120; // Move up from 130 to 120
      } else if (screenWidth <= 1280) {
        // Large tablets, small laptops
        buttonWidth = 230;
        buttonHeight = 65;
        buttonYOffset = 125; // Move up from 135 to 125
      } else if (screenWidth <= 1440) {
        // Desktop
        buttonWidth = 240;
        buttonHeight = 68;
        buttonYOffset = 130; // Move up from 140 to 130
      } else {
        // Large Desktop
        buttonWidth = 250;
        buttonHeight = 70;
        buttonYOffset = 135; // Move up from 145 to 135
      }
      
      this.playButton.setPosition(centerX, borderCenterY + buttonYOffset);
      this.playButton.setDisplaySize(buttonWidth, buttonHeight);
    }

    if (this.aboutButton) {
      const borderCenterY = centerY + 80;
      
      let buttonWidth: number;
      let buttonHeight: number;
      let buttonYOffset: number;
      
      if (screenWidth <= 320) {
        // iPhone 5, older small devices
        buttonWidth = 140;
        buttonHeight = 40;
        buttonYOffset = 35; // Move up from 50 to 35
      } else if (screenWidth <= 360) {
        // Samsung Galaxy S22, Galaxy S21, etc.
        buttonWidth = 145;
        buttonHeight = 42;
        buttonYOffset = 37; // Move up from 50 to 37
      } else if (screenWidth <= 375) {
        // iPhone 11, iPhone X, iPhone 12 mini
        buttonWidth = 150;
        buttonHeight = 43;
        buttonYOffset = 38; // Move up from 50 to 38
      } else if (screenWidth <= 393) {
        // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
        buttonWidth = 155;
        buttonHeight = 44;
        buttonYOffset = 39; // Move up from 50 to 39
      } else if (screenWidth <= 414) {
        // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
        buttonWidth = 160;
        buttonHeight = 45;
        buttonYOffset = 40; // Move up from 50 to 40
      } else if (screenWidth <= 480) {
        // Larger Android devices, small tablets
        buttonWidth = 165;
        buttonHeight = 46;
        buttonYOffset = 42; // Move up from 50 to 42
      } else if (screenWidth <= 768) {
        // Mobile Landscape/Small Tablet
        buttonWidth = 170;
        buttonHeight = 48;
        buttonYOffset = 45; // Move up from 50 to 45
      } else if (screenWidth <= 1024) {
        // Tablet
        buttonWidth = 175;
        buttonHeight = 50;
        buttonYOffset = 47; // Move up from 50 to 47
      } else if (screenWidth <= 1440) {
        // Desktop
        buttonWidth = 180;
        buttonHeight = 50;
        buttonYOffset = 50; // Original position
      } else {
        // Large Desktop
        buttonWidth = 200;
        buttonHeight = 55;
        buttonYOffset = 50; // Original position
      }
      
      this.aboutButton.setPosition(centerX, borderCenterY + buttonYOffset);
      this.aboutButton.setDisplaySize(buttonWidth, buttonHeight);
    }

    // Update social media icons
    this.updateSocialMediaIcons(gameSize.width, gameSize.height);
    
    // Update terms text positioning and sizing
    this.updateTermsText(gameSize.width, gameSize.height);
  }

  private updateSocialMediaIcons(screenWidth: number, screenHeight: number): void {
    // Calculate responsive dimensions for social media icons
    let iconSize: number;
    let iconSpacing: number;
    let iconY: number;
    let iconFontSize: string;

    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      iconSize = 30;
      iconSpacing = 45;
      iconY = Math.max(40, screenHeight * 0.1);
      iconFontSize = "16px";
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      iconSize = 32;
      iconSpacing = 48;
      iconY = Math.max(45, screenHeight * 0.1);
      iconFontSize = "17px";
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      iconSize = 33;
      iconSpacing = 50;
      iconY = Math.max(48, screenHeight * 0.1);
      iconFontSize = "18px";
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      iconSize = 34;
      iconSpacing = 52;
      iconY = Math.max(50, screenHeight * 0.1);
      iconFontSize = "18px";
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      iconSize = 35;
      iconSpacing = 54;
      iconY = Math.max(52, screenHeight * 0.1);
      iconFontSize = "19px";
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      iconSize = 36;
      iconSpacing = 55;
      iconY = Math.max(54, screenHeight * 0.1);
      iconFontSize = "19px";
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      iconSize = 37;
      iconSpacing = 56;
      iconY = Math.max(56, screenHeight * 0.1);
      iconFontSize = "20px";
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      iconSize = 38;
      iconSpacing = 58;
      iconY = Math.max(58, screenHeight * 0.1);
      iconFontSize = "20px";
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      iconSize = 40;
      iconSpacing = 60;
      iconY = Math.max(60, screenHeight * 0.1);
      iconFontSize = "21px";
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      iconSize = 42;
      iconSpacing = 62;
      iconY = Math.max(62, screenHeight * 0.1);
      iconFontSize = "22px";
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      iconSize = 44;
      iconSpacing = 65;
      iconY = Math.max(65, screenHeight * 0.1);
      iconFontSize = "23px";
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      iconSize = 48;
      iconSpacing = 70;
      iconY = Math.max(70, screenHeight * 0.1);
      iconFontSize = "25px";
    } else if (screenWidth <= 768) {
      // iPad Mini, standard tablets (8-inch)
      iconSize = 50;
      iconSpacing = 75;
      iconY = Math.max(75, screenHeight * 0.1);
      iconFontSize = "26px";
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      iconSize = 52;
      iconSpacing = 78;
      iconY = Math.max(78, screenHeight * 0.1);
      iconFontSize = "27px";
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      iconSize = 54;
      iconSpacing = 80;
      iconY = Math.max(80, screenHeight * 0.1);
      iconFontSize = "28px";
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9", large tablets
      iconSize = 56;
      iconSpacing = 85;
      iconY = Math.max(85, screenHeight * 0.1);
      iconFontSize = "29px";
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      iconSize = 58;
      iconSpacing = 90;
      iconY = Math.max(90, screenHeight * 0.1);
      iconFontSize = "30px";
    } else if (screenWidth <= 1440) {
      // Desktop
      iconSize = 60;
      iconSpacing = 95;
      iconY = Math.max(95, screenHeight * 0.1);
      iconFontSize = "31px";
    } else {
      // Large Desktop
      iconSize = 65;
      iconSpacing = 100;
      iconY = Math.max(100, screenHeight * 0.1);
      iconFontSize = "33px";
    }

    const startX = screenWidth / 2 - (iconSpacing * 1); // Center 3 icons

    // Update each social media icon
    this.socialIcons.forEach((icon, index) => {
      const iconX = startX + index * iconSpacing;
      icon.setPosition(iconX, iconY);
      icon.setDisplaySize(iconSize, iconSize);
      
      // Update background circle if it exists
      const background = this.socialIconBackgrounds[index];
      if (background) {
        background.clear();
        if (screenWidth <= 1024) {
          // Show background for mobile and tablet
          background.fillStyle(0x000000, 0.6);
          background.fillCircle(iconX, iconY, iconSize / 2 + 5);
          background.lineStyle(2, 0xFFD700, 1);
          background.strokeCircle(iconX, iconY, iconSize / 2 + 5);
        }
        // For desktop (screenWidth > 1024), background remains cleared (invisible)
      }
    });


  }

  private updateTermsText(screenWidth: number, screenHeight: number): void {
    if (!this.termsStaticText || !this.termsLink || !this.termsUnderline) return;

    const centerX = screenWidth / 2;
    const centerY = screenHeight / 2;
    const borderCenterY = centerY + 80;

    // Calculate responsive positioning and sizing
    let fontSize: string;
    let termsYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      fontSize = "9px";
      termsYOffset = 120;
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      fontSize = "9px";
      termsYOffset = 125;
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      fontSize = "10px";
      termsYOffset = 130;
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      fontSize = "10px";
      termsYOffset = 135;
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      fontSize = "10px";
      termsYOffset = 140;
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      fontSize = "10px";
      termsYOffset = 142; // Optimized for Pixel 9a
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      fontSize = "11px";
      termsYOffset = 145; // Optimized for OnePlus 13
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      fontSize = "10px";
      termsYOffset = 140; // Reduced offset for smaller screens (from 180)
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      fontSize = "11px";
      termsYOffset = 148; // Optimized for Galaxy S25 Ultra
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      fontSize = "11px";
      termsYOffset = 150; // Optimized for iPhone 16 Pro Max
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      fontSize = "12px";
      termsYOffset = 155;
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      fontSize = "13px";
      termsYOffset = 160; // Optimized for Z Fold 7 unfolded
    } else if (screenWidth <= 768) {
      // iPad Mini, standard tablets (8-inch)
      fontSize = "13px";
      termsYOffset = 165;
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      fontSize = "14px";
      termsYOffset = 170;
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      fontSize = "14px";
      termsYOffset = 175;
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9", large tablets
      fontSize = "15px";
      termsYOffset = 180;
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      fontSize = "15px";
      termsYOffset = 185;
    } else if (screenWidth <= 1440) {
      // Desktop
      fontSize = "14px";
      termsYOffset = 200;
    } else {
      // Large Desktop
      fontSize = "15px";
      termsYOffset = 200;
    }
    
    // Update text positioning and sizing
    this.termsStaticText.setPosition(0, borderCenterY + termsYOffset);
    this.termsStaticText.setStyle({ fontSize });

    this.termsLink.setPosition(0, borderCenterY + termsYOffset);
    this.termsLink.setStyle({ fontSize });

    // Reposition the link right after the static text
    this.termsLink.setX(this.termsStaticText.x + this.termsStaticText.width);

    // Re-center both text elements as a group
    const totalWidth = this.termsStaticText.width + this.termsLink.width;
    const startX = centerX - totalWidth / 2;
    this.termsStaticText.setX(startX);
    this.termsLink.setX(startX + this.termsStaticText.width);

    // Update underline position
    this.termsUnderline.clear();
    const underlineY = borderCenterY + termsYOffset + 6;
    const underlineWidth = this.termsLink.width;
    const underlineX = this.termsLink.x;

    this.termsUnderline.lineStyle(1, 0xF5F5DC, 0.8);
    this.termsUnderline.beginPath();
    this.termsUnderline.moveTo(underlineX, underlineY);
    this.termsUnderline.lineTo(underlineX + underlineWidth, underlineY);
    this.termsUnderline.strokePath();
  }

  private createLayeredBackground(): void {
    // Purpose: Creates sophisticated layered background effects with responsive color adjustments
    this.backgroundLayers = [];
    
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    
    // Responsive color adjustments based on screen size (reduced darkness)
    let overlayOpacity: number;
    if (screenWidth <= 480) {
      // Mobile Portrait: Lighter overlays (40% opacity) for better visibility
      overlayOpacity = 0.4;
    } else if (screenWidth <= 768) {
      // Mobile Landscape/Tablet: Medium overlays (35% opacity)
      overlayOpacity = 0.35;
    } else {
      // Desktop: Standard overlays (30% opacity)
      overlayOpacity = 0.3;
    }
    
    // 1. Primary Background Color - Base Color #2F1B14 (dark brown/chocolate brown)
    const primaryBg = this.add.graphics();
    primaryBg.setDepth(-5);
    primaryBg.fillStyle(0x2F1B14, 1); // Dark brown base color
    primaryBg.fillRect(0, 0, screenWidth, screenHeight);
    this.backgroundLayers.push(primaryBg);
    
    // 2. Gradient Overlays - Top/Bottom and Middle sections
    const gradientOverlay = this.add.graphics();
    gradientOverlay.setDepth(-4);
    
    // Top section: rgba(0, 0, 0, 0.6) (60% black opacity)
    gradientOverlay.fillStyle(0x000000, overlayOpacity * 0.6);
    gradientOverlay.fillRect(0, 0, screenWidth, screenHeight * 0.3);
    
    // Bottom section: rgba(0, 0, 0, 0.6) (60% black opacity)
    gradientOverlay.fillStyle(0x000000, overlayOpacity * 0.6);
    gradientOverlay.fillRect(0, screenHeight * 0.7, screenWidth, screenHeight * 0.3);
    
    // Middle sections: rgba(0, 0, 0, 0.3-0.4) (30-40% black opacity)
    gradientOverlay.fillStyle(0x000000, overlayOpacity * 0.35);
    gradientOverlay.fillRect(0, screenHeight * 0.3, screenWidth, screenHeight * 0.4);
    
    this.backgroundLayers.push(gradientOverlay);
    
    // 3. Radial Gradient - Creates a subtle vignette effect
    const radialGradient = this.add.graphics();
    radialGradient.setDepth(-3);
    
    // Center: rgba(0, 0, 0, 0.2) (20% black opacity)
    // Edges: rgba(0, 0, 0, 0.6) (60% black opacity)
    const centerX = screenWidth / 2;
    const centerY = screenHeight / 2;
    const maxRadius = Math.max(screenWidth, screenHeight) * 0.8;
    
    // Create radial gradient effect
    for (let i = 0; i <= 10; i++) {
      const radius = (maxRadius * i) / 10;
      const alpha = 0.2 + (0.4 * i) / 10; // Interpolate from 0.2 to 0.6
      radialGradient.fillStyle(0x000000, overlayOpacity * alpha);
      radialGradient.fillCircle(centerX, centerY, radius);
    }
    
    this.backgroundLayers.push(radialGradient);
  }

  private createSocialMediaIcons(): void {
    // Calculate responsive dimensions based on screen size
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    let iconSize: number;
    let iconSpacing: number;
    let iconY: number;
    let iconFontSize: string;
    let glowThickness: number;

    if (screenWidth <= 480) {
      // Mobile Portrait
      iconSize = 35;
      iconSpacing = 50;
      iconY = Math.max(50, screenHeight * 0.08); // Ensure minimum 50px from top, or 8% of screen height
      iconFontSize = "18px";
      glowThickness = 2;
    } else if (screenWidth <= 768) {
      // Mobile Landscape / Small Tablet
      iconSize = 40;
      iconSpacing = 55;
      iconY = Math.max(60, screenHeight * 0.06); // Ensure minimum 60px from top, or 6% of screen height
      iconFontSize = "20px";
      glowThickness = 2;
    } else if (screenWidth <= 1024) {
      // Tablet
      iconSize = 42;
      iconSpacing = 60;
      iconY = Math.max(70, screenHeight * 0.05); // Ensure minimum 70px from top, or 5% of screen height
      iconFontSize = "21px";
      glowThickness = 3;
    } else {
      // Desktop
      iconSize = 45;
      iconSpacing = 65;
      iconY = Math.max(80, screenHeight * 0.04); // Ensure minimum 80px from top, or 4% of screen height
      iconFontSize = "22px";
      glowThickness = 3;
    }

    const startX = this.scale.width / 2 - (iconSpacing * 1); // Center 3 icons

    // Image-based social media icons
    const socialIcons = [
      {
        name: "X",
        type: "image",
        color: "#FFD700", // Gold color
        glowColor: 0xffd700, // Golden glow
        texture: "x-icon", // Image texture key
      },
      {
        name: "Discord",
        type: "image",
        color: "#FFD700", // Gold color
        glowColor: 0xffd700, // Golden glow
        texture: "discord-icon", // Image texture key
      },
      {
        name: "Telegram",
        type: "image",
        color: "#FFD700", // Gold color
        glowColor: 0xffd700, // Golden glow
        texture: "telegram-icon", // Image texture key
      },
    ];

    socialIcons.forEach((social, index) => {
      const iconX = startX + index * iconSpacing;

      // Create image-based icon
      const iconElement = this.add
        .image(iconX, iconY, social.texture)
        .setDisplaySize(iconSize, iconSize)
        .setOrigin(0.5, 0.5)
        .setDepth(100)
        .setInteractive({ useHandCursor: true });

      // Add background circle for better visibility on mobile and tablet only
      if (screenWidth <= 1024) {
        const iconBackground = this.add.graphics();
        iconBackground.setDepth(99);
        iconBackground.fillStyle(0x000000, 0.6); // Semi-transparent black background
        iconBackground.fillCircle(iconX, iconY, iconSize / 2 + 5);
        iconBackground.lineStyle(2, 0xFFD700, 1); // Golden border
        iconBackground.strokeCircle(iconX, iconY, iconSize / 2 + 5);
        
        // Store reference for responsive updates
        this.socialIconBackgrounds.push(iconBackground);
      } else {
        // Add null reference for desktop to maintain array alignment
        this.socialIconBackgrounds.push(null as any);
      }

      // Store references for responsive updates
      this.socialIcons.push(iconElement);

      // Enhanced interactive effects - removed hover scaling

      // Add click functionality with bounce-back effect
      iconElement.on("pointerdown", () => {
        // Play button sound
        SoundManager.getInstance().playGeneralButtonSound();
        
        // Click: 0.9x scale with bounce-back effect
        this.tweens.add({
          targets: iconElement,
          scaleX: 0.9,
          scaleY: 0.9,
          duration: 100,
          yoyo: true,
          ease: "Back.easeOut",
          onComplete: () => {
            switch (social.name) {
              case "X":
                window.open("https://x.com/greendalegame", "_blank");
                break;
              case "Discord":
                window.open("https://discord.gg/P6EEvJKe", "_blank");
                break;
              case "Telegram":
                window.open("https://t.me/greendale1", "_blank");
                break;
            }
          },
        });
      });
    });
  }

  private createMainTitle(centerX: number, centerY: number): void {
    // Purpose: Game logo displayed at the top of the border box
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    // Enhanced responsive positioning and scaling based on screen width and height
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    let logoScale: number;
    let logoYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      logoScale = screenHeight <= 568 ? 0.12 : 0.15;
      logoYOffset = -150;
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      logoScale = screenHeight <= 640 ? 0.13 : 0.16;
      logoYOffset = -160;
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      logoScale = screenHeight <= 667 ? 0.14 : 0.17;
      logoYOffset = -165;
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      logoScale = screenHeight <= 851 ? 0.15 : 0.18;
      logoYOffset = -170;
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      logoScale = screenHeight <= 896 ? 0.16 : 0.19;
      logoYOffset = -175;
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      logoScale = screenHeight <= 932 ? 0.16 : 0.19;
      logoYOffset = -175;
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      logoScale = screenHeight <= 950 ? 0.17 : 0.2;
      logoYOffset = -180;
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      logoScale = screenHeight <= 600 ? 0.15 : 0.2;
      logoYOffset = -200; // Move logo down by 100px from original position
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      logoScale = screenHeight <= 1100 ? 0.18 : 0.21;
      logoYOffset = -185;
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      logoScale = screenHeight <= 1200 ? 0.19 : 0.22;
      logoYOffset = -190;
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      logoScale = screenHeight <= 800 ? 0.2 : 0.25;
      logoYOffset = -220;
    } else if (screenWidth <= 640) {
      // iPad Mini (7.9-inch), small Android tablets
      logoScale = screenHeight <= 900 ? 0.22 : 0.27;
      logoYOffset = -230;
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      logoScale = screenHeight <= 900 ? 0.22 : 0.26;
      logoYOffset = -240;
    } else if (screenWidth <= 768) {
      // iPad Mini (8.3-inch), standard tablets (8-inch)
      logoScale = screenHeight <= 1024 ? 0.25 : 0.3;
      logoYOffset = -250;
    } else if (screenWidth <= 800) {
      // iPad (9th gen), Samsung Galaxy Tab S6 Lite
      logoScale = screenHeight <= 1080 ? 0.26 : 0.31;
      logoYOffset = -255;
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      logoScale = screenHeight <= 1180 ? 0.28 : 0.33;
      logoYOffset = -260;
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      logoScale = screenHeight <= 1194 ? 0.29 : 0.34;
      logoYOffset = -265;
    } else if (screenWidth <= 900) {
      // iPad Pro 12.9" (portrait), large Android tablets
      logoScale = screenHeight <= 1200 ? 0.31 : 0.36;
      logoYOffset = -270;
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9" (landscape), large tablets
      logoScale = screenHeight <= 1366 ? 0.32 : 0.37;
      logoYOffset = -280;
    } else if (screenWidth <= 1080) {
      // Large Android tablets, Samsung Galaxy Tab S8 Ultra
      logoScale = screenHeight <= 1400 ? 0.33 : 0.38;
      logoYOffset = -285;
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      logoScale = screenHeight <= 800 ? 0.35 : 0.4;
      logoYOffset = -300;
    } else if (screenWidth <= 1440) {
      // Desktop
      logoScale = screenHeight <= 900 ? 0.4 : 0.45;
      logoYOffset = -320;
    } else {
      // Large Desktop
      logoScale = screenHeight <= 900 ? 0.45 : 0.5;
      logoYOffset = -340;
    }
    
    // Add logo image with responsive positioning
    this.logo = this.add.image(centerX, borderCenterY + logoYOffset, "logo");
    this.logo.setOrigin(0.5, 0.5);
    this.logo.setDepth(100); // Top layer
    this.logo.setScale(logoScale);
  }

  private createPlayButton(centerX: number, centerY: number): void {
    // Purpose: Main game start button
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    // Responsive button positioning and sizing
    const screenWidth = this.scale.width;
    let buttonWidth: number;
    let buttonHeight: number;
    let buttonYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      buttonWidth = 140;
      buttonHeight = 40;
      buttonYOffset = 95; // Move up from 110 to 95
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      buttonWidth = 145;
      buttonHeight = 42;
      buttonYOffset = 97; // Move up from 110 to 97
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      buttonWidth = 150;
      buttonHeight = 43;
      buttonYOffset = 98; // Move up from 110 to 98
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      buttonWidth = 155;
      buttonHeight = 44;
      buttonYOffset = 99; // Move up from 110 to 99
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      buttonWidth = 160;
      buttonHeight = 45;
      buttonYOffset = 100; // Move up from 110 to 100
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      buttonWidth = 162;
      buttonHeight = 46;
      buttonYOffset = 101; // Optimized for Pixel 9a
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      buttonWidth = 165;
      buttonHeight = 47;
      buttonYOffset = 102; // Optimized for OnePlus 13
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      buttonWidth = 160;
      buttonHeight = 45;
      buttonYOffset = 100; // Move up from 110 to 100
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      buttonWidth = 170;
      buttonHeight = 48;
      buttonYOffset = 103; // Optimized for Galaxy S25 Ultra
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      buttonWidth = 175;
      buttonHeight = 49;
      buttonYOffset = 104; // Optimized for iPhone 16 Pro Max
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      buttonWidth = 170;
      buttonHeight = 48;
      buttonYOffset = 105; // Move up from 110 to 105
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      buttonWidth = 175;
      buttonHeight = 50;
      buttonYOffset = 108; // Optimized for Z Fold 7 unfolded
    } else if (screenWidth <= 768) {
      // iPad Mini, standard tablets (8-inch)
      buttonWidth = 170;
      buttonHeight = 48;
      buttonYOffset = 110; // Move up from 120 to 110
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      buttonWidth = 175;
      buttonHeight = 50;
      buttonYOffset = 115; // Move up from 125 to 115
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      buttonWidth = 175;
      buttonHeight = 50;
      buttonYOffset = 118; // Move up from 128 to 118
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9", large tablets
      buttonWidth = 175;
      buttonHeight = 50;
      buttonYOffset = 120; // Move up from 130 to 120
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      buttonWidth = 180;
      buttonHeight = 50;
      buttonYOffset = 125; // Move up from 135 to 125
    } else if (screenWidth <= 1440) {
      // Desktop
      buttonWidth = 180;
      buttonHeight = 50;
      buttonYOffset = 130; // Move up from 140 to 130
    } else {
      // Large Desktop
      buttonWidth = 200;
      buttonHeight = 55;
      buttonYOffset = 135; // Move up from 145 to 135
    }
    
    // Create play button using the play.png image with responsive positioning
    this.playButton = this.add.image(centerX, borderCenterY + buttonYOffset, "play-button");
    this.playButton.setOrigin(0.5, 0.5);
    this.playButton.setDepth(100);
    this.playButton.setInteractive({ useHandCursor: true });
    
    // Set the button size
    this.playButton.setDisplaySize(buttonWidth, buttonHeight);
    
    // Add click event
    this.playButton.on("pointerdown", () => {
      // Play button sound
      SoundManager.getInstance().playButtonSound();
      
      // Click effect: 0.95x scale momentarily
      this.playButton.setScale(0.95);
      this.time.delayedCall(100, () => {
        this.playButton.setScale(1.0);
      });
      
      this.handleStartClick();
    });
    
    // Add hover effects (same as About button)
    this.playButton.on("pointerover", () => {
      // Hover: 1.1x scale + yellow tint
      this.playButton.setScale(1.1);
      this.playButton.setTint(0xffff00);
    });
    
    this.playButton.on("pointerout", () => {
      // Reset scale and tint
      this.playButton.setScale(1.0);
      this.playButton.clearTint();
    });
  }

  private createBorderBox(centerX: number, centerY: number): void {
    // Purpose: Creates a decorative wooden frame/border around the main UI content
    const borderCenterY = centerY + 80; // Position further down from center
    
    this.borderBox = this.add.image(centerX, borderCenterY, "wood-border");
    this.borderBox.setOrigin(0.5, 0.5);
    this.borderBox.setDepth(95); // Layered above the dark brown background box
    
    // Responsive border box sizing
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    let borderWidth: number;
    let borderHeight: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      borderWidth = Math.min(screenWidth * 0.95, 300);
      borderHeight = Math.min(screenHeight * 0.5, 280);
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      borderWidth = Math.min(screenWidth * 0.94, 340);
      borderHeight = Math.min(screenHeight * 0.52, 320);
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      borderWidth = Math.min(screenWidth * 0.93, 350);
      borderHeight = Math.min(screenHeight * 0.53, 330);
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      borderWidth = Math.min(screenWidth * 0.92, 360);
      borderHeight = Math.min(screenHeight * 0.54, 340);
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      borderWidth = Math.min(screenWidth * 0.91, 380);
      borderHeight = Math.min(screenHeight * 0.55, 350);
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      borderWidth = Math.min(screenWidth * 0.92, 400);
      borderHeight = Math.min(screenHeight * 0.55, 350);
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      borderWidth = Math.min(screenWidth * 0.9, 450);
      borderHeight = Math.min(screenHeight * 0.58, 400);
    } else if (screenWidth <= 640) {
      // iPad Mini (7.9-inch), small Android tablets
      borderWidth = Math.min(screenWidth * 0.88, 480);
      borderHeight = Math.min(screenHeight * 0.6, 420);
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      borderWidth = Math.min(screenWidth * 0.86, 520);
      borderHeight = Math.min(screenHeight * 0.62, 450);
    } else if (screenWidth <= 768) {
      // iPad Mini (8.3-inch), standard tablets (8-inch)
      borderWidth = Math.min(screenWidth * 0.85, 550);
      borderHeight = Math.min(screenHeight * 0.63, 480);
    } else if (screenWidth <= 800) {
      // iPad (9th gen), Samsung Galaxy Tab S6 Lite
      borderWidth = Math.min(screenWidth * 0.84, 580);
      borderHeight = Math.min(screenHeight * 0.64, 500);
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      borderWidth = Math.min(screenWidth * 0.83, 600);
      borderHeight = Math.min(screenHeight * 0.65, 520);
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      borderWidth = Math.min(screenWidth * 0.82, 620);
      borderHeight = Math.min(screenHeight * 0.66, 540);
    } else if (screenWidth <= 900) {
      // iPad Pro 12.9" (portrait), large Android tablets
      borderWidth = Math.min(screenWidth * 0.81, 650);
      borderHeight = Math.min(screenHeight * 0.67, 560);
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9" (landscape), large tablets
      borderWidth = Math.min(screenWidth * 0.8, 680);
      borderHeight = Math.min(screenHeight * 0.68, 580);
    } else if (screenWidth <= 1080) {
      // Large Android tablets, Samsung Galaxy Tab S8 Ultra
      borderWidth = Math.min(screenWidth * 0.79, 700);
      borderHeight = Math.min(screenHeight * 0.69, 600);
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      borderWidth = Math.min(screenWidth * 0.78, 720);
      borderHeight = Math.min(screenHeight * 0.7, 620);
    } else if (screenWidth <= 1440) {
      // Desktop
      borderWidth = 600;
      borderHeight = 600;
    } else {
      // Large Desktop
      borderWidth = Math.min(screenWidth * 0.72, 800);
      borderHeight = Math.min(screenHeight * 0.75, 700);
    }
    
    this.borderBox.setDisplaySize(borderWidth, borderHeight);
  }

  private createDarkBorderBox(centerX: number, centerY: number): void {
    // Purpose: Creates a dark brown rectangular background behind the wooden border
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    this.darkBorderBox = this.add.graphics();
    this.darkBorderBox.setDepth(94); // Behind the wooden border
    
    // Responsive dark border box sizing to match the wooden border
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    let borderWidth: number;
    let borderHeight: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      borderWidth = Math.min(screenWidth * 0.95, 300);
      borderHeight = Math.min(screenHeight * 0.5, 280);
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      borderWidth = Math.min(screenWidth * 0.94, 340);
      borderHeight = Math.min(screenHeight * 0.52, 320);
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      borderWidth = Math.min(screenWidth * 0.93, 350);
      borderHeight = Math.min(screenHeight * 0.53, 330);
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      borderWidth = Math.min(screenWidth * 0.92, 360);
      borderHeight = Math.min(screenHeight * 0.54, 340);
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      borderWidth = Math.min(screenWidth * 0.91, 380);
      borderHeight = Math.min(screenHeight * 0.55, 350);
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      borderWidth = Math.min(screenWidth * 0.92, 400);
      borderHeight = Math.min(screenHeight * 0.55, 350);
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      borderWidth = Math.min(screenWidth * 0.9, 450);
      borderHeight = Math.min(screenHeight * 0.58, 400);
    } else if (screenWidth <= 640) {
      // iPad Mini (7.9-inch), small Android tablets
      borderWidth = Math.min(screenWidth * 0.88, 480);
      borderHeight = Math.min(screenHeight * 0.6, 420);
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      borderWidth = Math.min(screenWidth * 0.86, 520);
      borderHeight = Math.min(screenHeight * 0.62, 450);
    } else if (screenWidth <= 768) {
      // iPad Mini (8.3-inch), standard tablets (8-inch)
      borderWidth = Math.min(screenWidth * 0.85, 550);
      borderHeight = Math.min(screenHeight * 0.63, 480);
    } else if (screenWidth <= 800) {
      // iPad (9th gen), Samsung Galaxy Tab S6 Lite
      borderWidth = Math.min(screenWidth * 0.84, 580);
      borderHeight = Math.min(screenHeight * 0.64, 500);
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      borderWidth = Math.min(screenWidth * 0.83, 600);
      borderHeight = Math.min(screenHeight * 0.65, 520);
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      borderWidth = Math.min(screenWidth * 0.82, 620);
      borderHeight = Math.min(screenHeight * 0.66, 540);
    } else if (screenWidth <= 900) {
      // iPad Pro 12.9" (portrait), large Android tablets
      borderWidth = Math.min(screenWidth * 0.81, 650);
      borderHeight = Math.min(screenHeight * 0.67, 560);
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9" (landscape), large tablets
      borderWidth = Math.min(screenWidth * 0.8, 680);
      borderHeight = Math.min(screenHeight * 0.68, 580);
    } else if (screenWidth <= 1080) {
      // Large Android tablets, Samsung Galaxy Tab S8 Ultra
      borderWidth = Math.min(screenWidth * 0.79, 700);
      borderHeight = Math.min(screenHeight * 0.69, 600);
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      borderWidth = Math.min(screenWidth * 0.78, 720);
      borderHeight = Math.min(screenHeight * 0.7, 620);
    } else if (screenWidth <= 1440) {
      // Desktop
      borderWidth = 500;
      borderHeight = 500;
    } else {
      // Large Desktop
      borderWidth = 600;
      borderHeight = 600;
    }
    
    // Fill with dark brown background
    this.darkBorderBox.fillStyle(0x3D2817, 1); // Dark brown color
    this.darkBorderBox.fillRoundedRect(
      centerX - borderWidth / 2, 
      borderCenterY - borderHeight / 2, 
      borderWidth, 
      borderHeight, 
      15
    );
  }

  private createDescriptionText(centerX: number, centerY: number): void {
    // Purpose: Description text in the border box
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    const description = "Farm, craft, and trade in a world you truly own. But your journey doesn't stop at your homestead. Explore a living RPG world, embark on quests for rare rewards, and level up unique skills. In Greendale, your harvest, tools, and discovered artifacts are all valuable NFTs on the Solana blockchain. It's your farm, your assets, your profit—and your adventure to define.";
    
    // Responsive text sizing and positioning
    const screenWidth = this.scale.width;
    let fontSize: string;
    let wordWrapWidth: number;
    let descriptionYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      fontSize = "10px";
      wordWrapWidth = Math.min(screenWidth * 0.85, 270);
      descriptionYOffset = -70; // Move up from -60 to -70
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      fontSize = "11px";
      wordWrapWidth = Math.min(screenWidth * 0.83, 300);
      descriptionYOffset = -65; // Move up from -55 to -65
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      fontSize = "11px";
      wordWrapWidth = Math.min(screenWidth * 0.82, 310);
      descriptionYOffset = -60; // Move up from -50 to -60
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      fontSize = "12px";
      wordWrapWidth = Math.min(screenWidth * 0.81, 320);
      descriptionYOffset = -55; // Move up from -45 to -55
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      fontSize = "12px";
      wordWrapWidth = Math.min(screenWidth * 0.8, 330);
      descriptionYOffset = -50; // Move up from -40 to -50
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      fontSize = "12px";
      wordWrapWidth = Math.min(screenWidth * 0.8, 340);
      descriptionYOffset = -48; // Optimized for Pixel 9a
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      fontSize = "13px";
      wordWrapWidth = Math.min(screenWidth * 0.79, 350);
      descriptionYOffset = -45; // Optimized for OnePlus 13
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      fontSize = "12px";
      wordWrapWidth = Math.min(screenWidth * 0.8, 350);
      descriptionYOffset = -45; // Move up from -35 to -45
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      fontSize = "13px";
      wordWrapWidth = Math.min(screenWidth * 0.78, 380);
      descriptionYOffset = -42; // Optimized for Galaxy S25 Ultra
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      fontSize = "13px";
      wordWrapWidth = Math.min(screenWidth * 0.77, 390);
      descriptionYOffset = -40; // Optimized for iPhone 16 Pro Max
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      fontSize = "13px";
      wordWrapWidth = Math.min(screenWidth * 0.65, 380);
      descriptionYOffset = -40; // Optimized for small tablets
    } else if (screenWidth <= 640) {
      // iPad Mini (7.9-inch), small Android tablets
      fontSize = "14px";
      wordWrapWidth = Math.min(screenWidth * 0.63, 400);
      descriptionYOffset = -38; // Optimized for iPad Mini
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      fontSize = "14px";
      wordWrapWidth = Math.min(screenWidth * 0.61, 420);
      descriptionYOffset = -35; // Optimized for Z Fold 7 unfolded
    } else if (screenWidth <= 768) {
      // iPad Mini (8.3-inch), standard tablets (8-inch)
      fontSize = "14px";
      wordWrapWidth = Math.min(screenWidth * 0.6, 440);
      descriptionYOffset = -35; // Optimized for iPad Mini
    } else if (screenWidth <= 800) {
      // iPad (9th gen), Samsung Galaxy Tab S6 Lite
      fontSize = "15px";
      wordWrapWidth = Math.min(screenWidth * 0.58, 460);
      descriptionYOffset = -32; // Optimized for iPad 9th gen
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      fontSize = "15px";
      wordWrapWidth = Math.min(screenWidth * 0.57, 480);
      descriptionYOffset = -30; // Optimized for iPad Air
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      fontSize = "15px";
      wordWrapWidth = Math.min(screenWidth * 0.56, 500);
      descriptionYOffset = -30; // Optimized for iPad Pro 11"
    } else if (screenWidth <= 900) {
      // iPad Pro 12.9" (portrait), large Android tablets
      fontSize = "16px";
      wordWrapWidth = Math.min(screenWidth * 0.55, 520);
      descriptionYOffset = -28; // Optimized for iPad Pro 12.9" portrait
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9" (landscape), large tablets
      fontSize = "16px";
      wordWrapWidth = Math.min(screenWidth * 0.54, 540);
      descriptionYOffset = -25; // Optimized for iPad Pro 12.9" landscape
    } else if (screenWidth <= 1080) {
      // Large Android tablets, Samsung Galaxy Tab S8 Ultra
      fontSize = "16px";
      wordWrapWidth = Math.min(screenWidth * 0.53, 560);
      descriptionYOffset = -23; // Optimized for large Android tablets
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      fontSize = "16px";
      wordWrapWidth = Math.min(screenWidth * 0.52, 580);
      descriptionYOffset = -20; // Optimized for large tablets
    } else if (screenWidth <= 1440) {
      // Desktop
      fontSize = "15px";
      wordWrapWidth = 400;
      descriptionYOffset = -80; // Original position
    } else {
      // Large Desktop
      fontSize = "16px";
      wordWrapWidth = 450;
      descriptionYOffset = -80; // Original position
    }
    
    this.descriptionText = this.add.text(centerX, borderCenterY + descriptionYOffset, description, {
      fontSize: fontSize,
      color: "#F5F5DC", // Cream color
      fontFamily: "PressStart2P",
      fontStyle: "bold",
      wordWrap: { width: wordWrapWidth },
      lineSpacing: 6,
      align: "center"
    });
    
    this.descriptionText.setOrigin(0.5, 0.5);
    this.descriptionText.setDepth(100); // Top layer
  }

  private createAboutButton(centerX: number, centerY: number): void {
    // Purpose: Interactive button to show game information
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    // Responsive button positioning and sizing
    const screenWidth = this.scale.width;
    let buttonWidth: number;
    let buttonHeight: number;
    let buttonYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      buttonWidth = 140;
      buttonHeight = 40;
      buttonYOffset = 35; // Move up from 50 to 35
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      buttonWidth = 145;
      buttonHeight = 42;
      buttonYOffset = 37; // Move up from 50 to 37
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      buttonWidth = 150;
      buttonHeight = 43;
      buttonYOffset = 38; // Move up from 50 to 38
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      buttonWidth = 155;
      buttonHeight = 44;
      buttonYOffset = 39; // Move up from 50 to 39
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      buttonWidth = 160;
      buttonHeight = 45;
      buttonYOffset = 40; // Move up from 50 to 40
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      buttonWidth = 165;
      buttonHeight = 46;
      buttonYOffset = 42; // Move up from 50 to 42
    } else if (screenWidth <= 768) {
      // Mobile Landscape/Small Tablet
      buttonWidth = 170;
      buttonHeight = 48;
      buttonYOffset = 45; // Move up from 50 to 45
    } else if (screenWidth <= 1024) {
      // Tablet
      buttonWidth = 175;
      buttonHeight = 50;
      buttonYOffset = 47; // Move up from 50 to 47
    } else if (screenWidth <= 1440) {
      // Desktop
      buttonWidth = 180;
      buttonHeight = 50;
      buttonYOffset = 50; // Original position
    } else {
      // Large Desktop
      buttonWidth = 200;
      buttonHeight = 55;
      buttonYOffset = 50; // Original position
    }
    
    // Create about button using the about.png image with responsive positioning
    this.aboutButton = this.add.image(centerX, borderCenterY + buttonYOffset, "about-button");
    this.aboutButton.setOrigin(0.5, 0.5);
    this.aboutButton.setDepth(100);
    this.aboutButton.setInteractive({ useHandCursor: true });
    
    // Set the button size
    this.aboutButton.setDisplaySize(buttonWidth, buttonHeight);
    
    // Add click event to open doc.greendale.com
    this.aboutButton.on("pointerdown", () => {
      // Play button sound
      SoundManager.getInstance().playGeneralButtonSound();
      
      // Click effect: 0.95x scale momentarily
      this.aboutButton.setScale(0.95);
      this.time.delayedCall(100, () => {
        this.aboutButton.setScale(1.0);
      });
      
      window.open("https://doc.greendale.games", "_blank");
    });
    
    // Add hover effects
    this.aboutButton.on("pointerover", () => {
      // Hover: 1.1x scale + yellow tint
      this.aboutButton.setScale(1.1);
      this.aboutButton.setTint(0xffff00);
    });
    
    this.aboutButton.on("pointerout", () => {
      // Reset scale and tint
      this.aboutButton.setScale(1.0);
      this.aboutButton.clearTint();
    });
  }

  createMedievalButton(
    x: number,
    y: number,
    text: string,
    callback: () => void,
    options: { width?: number; height?: number; fontSize?: string } = {},
  ): GameObjects.Text {
    const { width = 200, height = 60, fontSize = "28px" } = options;

    // Create medieval-themed button with 3D golden styling
    const button = this.add
      .text(x, y, text, {
        fontSize: fontSize,
        color: "#FFFFFF", // White text for contrast
        fontFamily: "PixelHeading", // Medieval pixel font
        stroke: "#4A3017", // Dark brown stroke
        strokeThickness: 3,
        padding: { left: 30, right: 30, top: 15, bottom: 15 },
      })
      .setOrigin(0.5)
      .setDepth(102)
      .setInteractive({ useHandCursor: true });

    // Create 3D medieval button background
    const buttonBg = this.add.graphics();
    buttonBg.setDepth(99);

    // Function to draw the 3D medieval button background
    const drawMedievalButtonBg = (isHovered: boolean = false, isPressed: boolean = false) => {
      buttonBg.clear();

      const bgX = x - width / 2;
      const bgY = y - height / 2;

      if (isPressed) {
        // Pressed state - darker medieval colors
        buttonBg.fillStyle(0x654321, 1); // Dark brown
        buttonBg.fillRoundedRect(bgX, bgY, width, height, 15);

        // Dark brown border for pressed state
        buttonBg.lineStyle(4, 0x4a3017, 1); // Very dark brown border
        buttonBg.strokeRoundedRect(bgX, bgY, width, height, 15);
        buttonBg.lineStyle(2, 0x2f1b14, 1); // Darker inner border
        buttonBg.strokeRoundedRect(bgX + 3, bgY + 3, width - 6, height - 6, 12);

        button.setColor("#E0E0E0"); // Slightly darker text when pressed
      } else if (isHovered) {
        // Hover state - bright golden colors with enhanced glow

        // 3D layers for depth
        buttonBg.fillStyle(0x4a3017, 1); // Dark brown shadow
        buttonBg.fillRoundedRect(bgX + 3, bgY + 3, width, height, 15);

        buttonBg.fillStyle(0x8b4513, 1); // Brown middle
        buttonBg.fillRoundedRect(bgX + 1, bgY + 1, width, height, 15);

        buttonBg.fillStyle(0xffd700, 1); // Bright gold main
        buttonBg.fillRoundedRect(bgX, bgY, width, height, 15);

        // Bright golden borders for hover
        buttonBg.lineStyle(4, 0xfffacd, 1); // Cream border
        buttonBg.strokeRoundedRect(bgX, bgY, width, height, 15);
        buttonBg.lineStyle(2, 0xffff99, 1); // Light yellow inner border
        buttonBg.strokeRoundedRect(bgX + 3, bgY + 3, width - 6, height - 6, 12);

        // Add outer golden glow effect for hover
        buttonBg.lineStyle(8, 0xffd700, 0.4);
        buttonBg.strokeRoundedRect(bgX - 4, bgY - 4, width + 8, height + 8, 19);

        button.setColor("#4A3017"); // Dark brown text on bright background
      } else {
        // Normal state - medieval golden look with 3D depth

        // 3D shadow layer
        buttonBg.fillStyle(0x4a3017, 1); // Dark brown shadow
        buttonBg.fillRoundedRect(bgX + 2, bgY + 2, width, height, 15);

        // Middle layer for depth
        buttonBg.fillStyle(0x8b4513, 1); // Brown middle
        buttonBg.fillRoundedRect(bgX + 1, bgY + 1, width, height, 15);

        // Main golden background
        buttonBg.fillStyle(0xdaa520, 1); // Goldenrod base
        buttonBg.fillRoundedRect(bgX, bgY, width, height, 15);

        // Multiple border layers for medieval 3D look
        buttonBg.lineStyle(4, 0xffd700, 1); // Gold outer border
        buttonBg.strokeRoundedRect(bgX, bgY, width, height, 15);
        buttonBg.lineStyle(3, 0xb8860b, 1); // Dark khaki middle border
        buttonBg.strokeRoundedRect(bgX + 2, bgY + 2, width - 4, height - 4, 13);
        buttonBg.lineStyle(2, 0xfffacd, 0.8); // Cream inner accent
        buttonBg.strokeRoundedRect(bgX + 4, bgY + 4, width - 8, height - 8, 11);

        button.setColor("#FFFFFF"); // White text
      }

      // Add medieval decorative elements at corners (golden ornaments)
      const decorativeCorners = [
        { x: bgX + 15, y: bgY + 15 },
        { x: bgX + width - 15, y: bgY + 15 },
        { x: bgX + 15, y: bgY + height - 15 },
        { x: bgX + width - 15, y: bgY + height - 15 },
      ];

      decorativeCorners.forEach(corner => {
        // Golden cross ornaments
        buttonBg.fillStyle(0xffd700, 0.9); // Bright gold
        // Create cross pattern for medieval look
        buttonBg.fillRect(corner.x - 1, corner.y - 6, 2, 12); // Vertical
        buttonBg.fillRect(corner.x - 6, corner.y - 1, 12, 2); // Horizontal
        buttonBg.fillCircle(corner.x, corner.y, 3); // Center circle

        // Dark brown center for depth
        buttonBg.fillStyle(0x8b4513, 1); // Brown center
        buttonBg.fillCircle(corner.x, corner.y, 1.5);
      });
    };

    // Initial button background
    drawMedievalButtonBg();

    // Enhanced hover and interaction effects with medieval theme
    button
      .on("pointerover", () => {
        drawMedievalButtonBg(true);
        this.tweens.add({
          targets: button,
          scaleX: 1.1,
          scaleY: 1.1,
          duration: 200,
          ease: "Back.easeOut",
        });
      })
      .on("pointerout", () => {
        drawMedievalButtonBg();
        this.tweens.add({
          targets: button,
          scaleX: 1.0,
          scaleY: 1.0,
          duration: 200,
          ease: "Power2",
        });
      })
      .on("pointerdown", () => {
        drawMedievalButtonBg(false, true);
        this.tweens.add({
          targets: button,
          scaleX: 0.95,
          scaleY: 0.95,
          duration: 100,
          ease: "Power2",
        });
      })
      .on("pointerup", () => {
        // Play button sound
        SoundManager.getInstance().playGeneralButtonSound();
        
        drawMedievalButtonBg(true);
        this.tweens.add({
          targets: button,
          scaleX: 1.1,
          scaleY: 1.1,
          duration: 150,
          ease: "Back.easeOut",
        });
        callback();
      });

    // Store reference for cleanup
    button.setData("background", buttonBg);

    return button;
  }

  private createTermsText(centerX: number, centerY: number): void {
    // Purpose: Terms of Service section with interactive link
    const borderCenterY = centerY + 80; // Match the wooden border position
    
    // Responsive text sizing and positioning
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;
    let fontSize: string;
    let termsYOffset: number;
    
    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      fontSize = "9px";
      termsYOffset = 120;
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      fontSize = "9px";
      termsYOffset = 125;
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      fontSize = "10px";
      termsYOffset = 130;
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      fontSize = "10px";
      termsYOffset = 135;
    } else if (screenWidth <= 414) {
      // iPhone 11 Pro Max, iPhone 12 Pro Max, iPhone 13 Pro Max
      fontSize = "10px";
      termsYOffset = 140;
    } else if (screenWidth <= 430) {
      // Google Pixel 9a, mid-range devices
      fontSize = "10px";
      termsYOffset = 142; // Optimized for Pixel 9a
    } else if (screenWidth <= 450) {
      // OnePlus 13, modern Android flagships
      fontSize = "11px";
      termsYOffset = 145; // Optimized for OnePlus 13
    } else if (screenWidth <= 480) {
      // Larger Android devices, small tablets
      fontSize = "10px";
      termsYOffset = 140; // Reduced offset for smaller screens (from 180)
    } else if (screenWidth <= 520) {
      // Samsung Galaxy S25 Ultra, large Android flagships
      fontSize = "11px";
      termsYOffset = 148; // Optimized for Galaxy S25 Ultra
    } else if (screenWidth <= 550) {
      // iPhone 16 Pro Max, large iPhone flagships
      fontSize = "11px";
      termsYOffset = 150; // Optimized for iPhone 16 Pro Max
    } else if (screenWidth <= 600) {
      // Small tablets (7-inch), Samsung Galaxy Tab A, etc.
      fontSize = "12px";
      termsYOffset = 155;
    } else if (screenWidth <= 720) {
      // Samsung Galaxy Z Fold 7 (unfolded), Google Pixel 9 Pro XL
      fontSize = "13px";
      termsYOffset = 160; // Optimized for Z Fold 7 unfolded
    } else if (screenWidth <= 768) {
      // iPad Mini, standard tablets (8-inch)
      fontSize = "13px";
      termsYOffset = 165;
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      fontSize = "14px";
      termsYOffset = 170;
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      fontSize = "14px";
      termsYOffset = 175;
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9", large tablets
      fontSize = "15px";
      termsYOffset = 180;
    } else if (screenWidth <= 1280) {
      // Large tablets, small laptops
      fontSize = "15px";
      termsYOffset = 185;
    } else if (screenWidth <= 1440) {
      // Desktop
      fontSize = "14px";
      termsYOffset = 200;
    } else {
      // Large Desktop
      fontSize = "15px";
      termsYOffset = 200;
    }
    
    // Static text: "By joining Greendale, you agree to our "
    this.termsStaticText = this.add.text(0, borderCenterY + termsYOffset, "By joining Greendale, you agree to our ", {
      fontSize: fontSize,
      color: "#F5F5DC", // Cream color
      fontFamily: "PressStart2P", // Retro pixel font
      fontStyle: "bold",
    });
    this.termsStaticText.setOrigin(0, 0.5);
    this.termsStaticText.setDepth(100);
    
    // Interactive link: "Terms of Service"
    this.termsLink = this.add.text(0, borderCenterY + termsYOffset, "Terms of Service", {
      fontSize: fontSize,
      color: "#F5F5DC", // Cream color
      fontFamily: "PressStart2P", // Retro pixel font
      fontStyle: "bold",
    });
    this.termsLink.setOrigin(0, 0.5);
    this.termsLink.setDepth(100);
    this.termsLink.setInteractive({ useHandCursor: true });
    
    // Position the link right after the static text
    this.termsLink.setX(this.termsStaticText.x + this.termsStaticText.width);
    
    // Center both text elements as a group
    const totalWidth = this.termsStaticText.width + this.termsLink.width;
    const startX = centerX - totalWidth / 2;
    this.termsStaticText.setX(startX);
    this.termsLink.setX(startX + this.termsStaticText.width);
    
    // Create underline for the link
    this.termsUnderline = this.add.graphics();
    this.termsUnderline.setDepth(99);
    
    const drawUnderline = (isHovered: boolean = false) => {
      this.termsUnderline.clear();
      const underlineY = borderCenterY + termsYOffset + 6; // 6px below text
      const underlineWidth = this.termsLink.width;
      const underlineX = this.termsLink.x;
      
      if (isHovered) {
        // Hover: 2px thick and fully opaque
        this.termsUnderline.lineStyle(2, 0xF5F5DC, 1);
      } else {
        // Normal: 1px thick with 0.8 opacity
        this.termsUnderline.lineStyle(1, 0xF5F5DC, 0.8);
      }
      this.termsUnderline.beginPath();
      this.termsUnderline.moveTo(underlineX, underlineY);
      this.termsUnderline.lineTo(underlineX + underlineWidth, underlineY);
      this.termsUnderline.strokePath();
    };
    
    // Draw initial underline
    drawUnderline();
    
    // Interactive features
    this.termsLink.on("pointerover", () => {
      // Hover: darker cream color and thicker underline
      this.termsLink.setColor("#E6E6C7"); // Slightly darker cream
      drawUnderline(true);
    });
    
    this.termsLink.on("pointerout", () => {
      // Reset to original styling
      this.termsLink.setColor("#F5F5DC"); // Original cream color
      drawUnderline(false);
    });
    
    this.termsLink.on("pointerdown", () => {
      // Play button sound
      SoundManager.getInstance().playGeneralButtonSound();
      
      // Emit event for React components to handle
      EventBus.emit("open-terms-of-service", {});
    });
  }

  createImageButton(x: number, y: number, texture: string, callback: () => void): GameObjects.Sprite {
    const button = this.add
      .sprite(x, y, texture)
      .setOrigin(0.5)
      .setDepth(100)
      .setInteractive({ useHandCursor: true })
      .on("pointerover", () => {
        button.setScale(1.1);
        button.setTint(0xffff00);
      })
      .on("pointerout", () => {
        button.setScale(1);
        button.clearTint();
      })
      .on("pointerdown", () => {
        button.setScale(0.95);
      })
      .on("pointerup", () => {
        // Play button sound
        SoundManager.getInstance().playGeneralButtonSound();
        
        button.setScale(1);
        callback();
      });

    return button;
  }

  private createLoadingElements(): void {
    // Get responsive center positions
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;

    // Modern loading text with consistent styling
    this.loadingText = this.add
      .text(centerX, centerY, "Loading game...", {
        fontSize: "18px",
        color: "#E6D7B8", // Warm off-white
        fontStyle: "bold",
        fontFamily: "serif",
        stroke: "#2F1B14", // Dark brown stroke
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(200);
    this.loadingText.visible = false;

    // Modern error message with clean styling
    this.errorText = this.add
      .text(centerX, centerY, "Error loading game data\nfrom blockchain", {
        fontSize: "20px",
        color: "#FF6B6B", // Soft red for errors
        fontStyle: "bold",
        fontFamily: "serif",
        stroke: "#2F1B14", // Dark brown stroke
        strokeThickness: 3,
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(200);
    this.errorText.visible = false;

    // Modern Try Again button matching the start button style
    this.tryAgainButton = this.add
      .text(centerX, centerY + 65, "Try Again", {
        fontSize: "18px",
        color: "#E6D7B8", // Warm off-white text
        fontStyle: "bold",
        fontFamily: "serif",
        stroke: "#2F1B14", // Dark brown stroke
        strokeThickness: 3,
        padding: { left: 20, right: 20, top: 12, bottom: 12 },
      })
      .setOrigin(0.5)
      .setDepth(200)
      .setInteractive({ useHandCursor: true });

    // Create background for Try Again button
    const tryAgainBg = this.add.graphics();
    tryAgainBg.setDepth(199);

    const drawTryAgainBg = (isHovered: boolean = false) => {
      tryAgainBg.clear();

      const bounds = this.tryAgainButton.getBounds();
      const width = bounds.width + 16;
      const height = bounds.height + 8;
      const bgX = centerX - width / 2;
      const bgY = centerY + 65 - height / 2;

      if (isHovered) {
        // Hover state
        tryAgainBg.fillStyle(0x3a2817, 0.95);
        tryAgainBg.fillRoundedRect(bgX, bgY, width, height, 6);
        tryAgainBg.lineStyle(2, 0xd4af37, 1);
        tryAgainBg.strokeRoundedRect(bgX, bgY, width, height, 6);
      } else {
        // Normal state
        tryAgainBg.fillStyle(0x2f1b14, 0.9);
        tryAgainBg.fillRoundedRect(bgX, bgY, width, height, 6);
        tryAgainBg.lineStyle(2, 0x8b4513, 1);
        tryAgainBg.strokeRoundedRect(bgX, bgY, width, height, 6);
      }
    };

    this.tryAgainButton
      .on("pointerover", () => {
        drawTryAgainBg(true);
        this.tryAgainButton.setColor("#FFD700");
      })
      .on("pointerout", () => {
        drawTryAgainBg();
        this.tryAgainButton.setColor("#E6D7B8");
      })
      .on("pointerdown", () => {
        // Play close sound
        SoundManager.getInstance().playCloseSound();
        this.handleStartClick();
      });

    this.tryAgainButton.visible = false;
    this.tryAgainButton.setData("background", tryAgainBg);

    // Mobile warning box background
    this.mobileWarningBox = this.add.graphics();
    this.mobileWarningBox.setDepth(199);
    this.mobileWarningBox.visible = false;

    // Mobile warning logo (initial creation, will be updated responsively)
    this.mobileWarningLogo = this.add.image(centerX, centerY - 60, "logo");
    this.mobileWarningLogo.setOrigin(0.5);
    this.mobileWarningLogo.setDepth(201);
    this.mobileWarningLogo.setDisplaySize(120, 60); // Default size, will be updated responsively
    this.mobileWarningLogo.visible = false;

    // Mobile warning text (initial creation, will be updated responsively)
    this.mobileWarningText = this.add
      .text(centerX, centerY + 20, "We detected you are using a mobile browser.\nFor the best experience, Please use PC or Desktop.", {
        fontSize: "16px",
        color: "#F5F5DC", // Cream color
        fontStyle: "bold",
        fontFamily: "serif",
        stroke: "#2F1B14", // Dark brown stroke
        strokeThickness: 3,
        align: "center",
        wordWrap: { width: 400 },
      })
      .setOrigin(0.5)
      .setDepth(201);
    this.mobileWarningText.visible = false;
  }

  private showError(message: string): void {
    // Hide loading elements
    this.loadingText.visible = false;

    // Update and show error message
    this.errorText.setText(message);
    this.errorText.visible = true;
    this.tryAgainButton.visible = true;

    // Allow trying again
    this.isLoading = false;
  }

  private showMobileWarning(): void {
    // Hide loading elements
    this.loadingText.visible = false;
    this.errorText.visible = false;
    this.tryAgainButton.visible = false;

    // Get responsive center positions
    const centerX = this.scale.width / 2;
    const centerY = this.scale.height / 2;
    const screenWidth = this.scale.width;
    const screenHeight = this.scale.height;

    // Responsive box dimensions based on screen size
    let boxWidth: number;
    let boxHeight: number;
    let logoSize: number;
    let fontSize: string;
    let textWordWrap: number;
    let logoYOffset: number;
    let textYOffset: number;

    if (screenWidth <= 320) {
      // iPhone 5, older small devices
      boxWidth = 280;
      boxHeight = 160;
      logoSize = 80;
      fontSize = "14px";
      textWordWrap = 250;
      logoYOffset = 50;
      textYOffset = 15;
    } else if (screenWidth <= 360) {
      // Samsung Galaxy S22, Galaxy S21, etc.
      boxWidth = 300;
      boxHeight = 170;
      logoSize = 85;
      fontSize = "14px";
      textWordWrap = 270;
      logoYOffset = 52;
      textYOffset = 16;
    } else if (screenWidth <= 375) {
      // iPhone 11, iPhone X, iPhone 12 mini
      boxWidth = 310;
      boxHeight = 175;
      logoSize = 90;
      fontSize = "15px";
      textWordWrap = 280;
      logoYOffset = 55;
      textYOffset = 18;
    } else if (screenWidth <= 393) {
      // iPhone 15, iPhone 14, Xiaomi Redmi Note 6 PRO
      boxWidth = 320;
      boxHeight = 180;
      logoSize = 95;
      fontSize = "15px";
      textWordWrap = 290;
      logoYOffset = 58;
      textYOffset = 20;
    } else if (screenWidth <= 414) {
      // iPhone 15 Plus, iPhone 14 Plus, iPhone 13 Pro Max
      boxWidth = 340;
      boxHeight = 185;
      logoSize = 100;
      fontSize = "16px";
      textWordWrap = 310;
      logoYOffset = 60;
      textYOffset = 20;
    } else if (screenWidth <= 428) {
      // iPhone 15 Pro Max, iPhone 14 Pro Max
      boxWidth = 350;
      boxHeight = 190;
      logoSize = 105;
      fontSize = "16px";
      textWordWrap = 320;
      logoYOffset = 62;
      textYOffset = 22;
    } else if (screenWidth <= 768) {
      // iPad Mini, standard tablets (8-inch)
      boxWidth = 450;
      boxHeight = 200;
      logoSize = 120;
      fontSize = "18px";
      textWordWrap = 400;
      logoYOffset = 60;
      textYOffset = 20;
    } else if (screenWidth <= 820) {
      // iPad Air, iPad Pro 10.5", Samsung Galaxy Tab S6
      boxWidth = 480;
      boxHeight = 210;
      logoSize = 130;
      fontSize = "19px";
      textWordWrap = 430;
      logoYOffset = 65;
      textYOffset = 22;
    } else if (screenWidth <= 834) {
      // iPad Pro 11", iPad Air 10.9"
      boxWidth = 490;
      boxHeight = 215;
      logoSize = 135;
      fontSize = "20px";
      textWordWrap = 440;
      logoYOffset = 68;
      textYOffset = 24;
    } else if (screenWidth <= 1024) {
      // iPad Pro 12.9", large tablets
      boxWidth = 500;
      boxHeight = 220;
      logoSize = 140;
      fontSize = "21px";
      textWordWrap = 450;
      logoYOffset = 70;
      textYOffset = 25;
    } else {
      // Large tablets, small laptops
      boxWidth = 520;
      boxHeight = 230;
      logoSize = 150;
      fontSize = "22px";
      textWordWrap = 470;
      logoYOffset = 75;
      textYOffset = 28;
    }

    // Calculate box position
    const boxX = centerX - boxWidth / 2;
    const boxY = centerY - boxHeight / 2;

    // Draw the dark brown border box
    this.mobileWarningBox.clear();
    
    // Draw dark brown background
    this.mobileWarningBox.fillStyle(0x2F1B14, 0.95); // Dark brown with high opacity
    this.mobileWarningBox.fillRoundedRect(boxX, boxY, boxWidth, boxHeight, 8);
    
    // Draw border
    this.mobileWarningBox.lineStyle(3, 0x8B4513, 1); // Brown border
    this.mobileWarningBox.strokeRoundedRect(boxX, boxY, boxWidth, boxHeight, 8);

    // Update logo position and size
    this.mobileWarningLogo.setPosition(centerX, centerY - logoYOffset);
    this.mobileWarningLogo.setDisplaySize(logoSize, logoSize / 2);

    // Update text position, size, and word wrap
    this.mobileWarningText.setPosition(centerX, centerY + textYOffset);
    this.mobileWarningText.setStyle({
      fontSize: fontSize,
      color: "#F5F5DC", // Cream color
      fontStyle: "bold",
      fontFamily: "serif",
      stroke: "#2F1B14", // Dark brown stroke
      strokeThickness: 3,
      align: "center",
      wordWrap: { width: textWordWrap },
    });

    // Show all mobile warning elements
    this.mobileWarningBox.visible = true;
    this.mobileWarningLogo.visible = true;
    this.mobileWarningText.visible = true;

    // Hide the warning after 5 seconds
    this.time.delayedCall(5000, () => {
      this.mobileWarningBox.visible = false;
      this.mobileWarningLogo.visible = false;
      this.mobileWarningText.visible = false;
    });
  }

  private async handleStartClick(): Promise<void> {
    if (this.isLoading) return; // Prevent multiple clicks

    // Check if user is on mobile/tablet device
    const isMobile = isMobileOrTablet();

    
    if (isMobile) {
      // Clean up any existing wallet connection listeners to prevent UI flashing
      EventBus.off("wallet-connection-response");
      this.showMobileWarning();
      return;
    }

    // Only proceed with wallet connection for desktop devices
    // Check if wallet is connected by emitting an event to React
    EventBus.emit("check-wallet-connection", {});

    // Wait for wallet connection response
    const isConnected = await this.waitForWalletResponse();

    if (isConnected) {
      this.startLoading();
    } else {
      // Immediately trigger wallet connection modal
      EventBus.emit("request-wallet-connection", {});

      // Wait for wallet connection after modal
      const connectedAfterModal = await this.waitForWalletResponse();

      if (connectedAfterModal) {
        this.startLoading();
      }
      // If user cancels wallet connection, just return to main menu (no error message)
    }
  }

  private waitForWalletResponse(): Promise<boolean> {
    return new Promise(resolve => {
      // Increased timeout to handle wagmi's automatic reconnection on page refresh
      const timeout = setTimeout(() => {
        EventBus.off("wallet-connection-response");
        resolve(false);
      }, 5000);

      EventBus.once("wallet-connection-response", (data: { connected: boolean }) => {
        clearTimeout(timeout);
        resolve(data.connected);
      });
    });
  }

  private startLoading(): void {
    if (this.isLoading) return; // Prevent multiple clicks

    this.isLoading = true;

    // Hide any error messages if they were showing
    this.errorText.visible = false;
    this.tryAgainButton.visible = false;

    // Hide the play button
    this.playButton.visible = false;

    // Start loading process
    this.time.delayedCall(100, async () => {
      try {
        // Try to load data from supabase (blockchain data provider)
        const saveManager = SystemManager.instance.saveManager;
        const saveData = await saveManager.retrieveData("supabase-only");

        // Change scene immediately
        this.changeScene(saveData);
      } catch (error) {

        // Show error message
        const errorMessage =
          error instanceof Error
            ? `Error loading game data:\n${error.message}`
            : "Error loading game data\nfrom blockchain";

        this.showError(errorMessage);
      }
    });
  }

  changeScene(gameData: GameSave | null): void {
    this.scene.start("Game", { gameData });
  }

  private loadAllIcons() {
    const ICON_PATHS = {
      items: {
        pickup: [
          "blueberry",
          "branches",
          "carrot",
          "carrot_seed",
          "diamond_bar",
          "diamond_ore",
          "iron_bar",
          "iron_ore",
          "rock",
          "stone_bar",
          "strawberry",
          "tomato",
          "tomato_seed",
          "wheat",
          "wheat_seed",
          "capsicum",
          "capsicum_seed",
          "celery",
          "celery_seed",
          "chilli",
          "chilli_seed",
          "corn",
          "corn_seed",
          "cucumber",
          "cucumber_seed",
          "garlic",
          "garlic_seed",
          "grape",
          "grape_seed",
          "lettuce",
          "lettuce_seed",
          "onion",
          "onion_seed",
          "potato",
          "potato_seed",
          "pumpkin",
          "pumpkin_seed",
          "radish",
          "radish_seed",
          "red_capsicum",
          "red_capsicum_seed",
          "red_radish",
          "red_radish_seed",
          "sunflower",
          "sunflower_seed",
          "turnip",
          "turnip_seed",
          "watermelon",
          "watermelon_seed",
          "watermelon_radish",
          "watermelon_radish_seed",
          "yellow_capsicum",
          "yellow_capsicum_seed",
        ],
        placeable: ["anvil", "wooden_chest", "workbench"],
      },
      placeable: ["bed", "bed_vertical", "cook_vertical", "furnace_vertical", "log"],
      tools: ["axe", "hoe", "pickaxe", "shovel", "sword"],
    };

    ICON_PATHS.items.pickup.forEach(icon => {
      this.load.image(icon, `/icons/items/pickup/${icon}.png`);
    });

    ICON_PATHS.items.placeable.forEach(icon => {
      this.load.image(icon, `/icons/items/placeable/${icon}.png`);
    });

    ICON_PATHS.placeable.forEach(icon => {
      this.load.image(icon, `/icons/placeable/${icon}.png`);
    });

    ICON_PATHS.tools.forEach(icon => {
      this.load.image(icon, `/icons/tools/${icon}.png`);
    });
  }

  // Create animations (moved from Preloader)
  private createAnimations() {
    const animations = ["down", "left", "right", "up"];
    const numberOfFramesPerCol = 3;

    animations.forEach((anim, index) => {
      this.anims.create({
        key: `ori-${anim}`,
        frames: this.anims.generateFrameNumbers(SPRITE_ID, {
          start: index * numberOfFramesPerCol,
          end: (index + 1) * numberOfFramesPerCol - 1,
        }),
        frameRate: 30,
        repeat: -1,
      });
    });

    const tools = ["water", "pickaxe", "hoe", "axe"];
    tools.forEach((tool, i) => {
      animations.forEach((anim, j) => {
        this.anims.create({
          key: `ori-${tool}-${anim}`,
          frames: [
            { key: "ori_actions", frame: i * 8 + j },
            { key: "ori_actions", frame: i * 8 + j + 4 },
          ],
          frameRate: 15,
          repeat: 0,
          yoyo: true,
          duration: 300, // Total animation duration in ms
        });
      });
    });
  }

  // Function to initialize default cursor
  private initializeDefaultCursor(): void {
    this.input.setDefaultCursor("url(mouse/middle_pointer.png), auto");
  }

}

    