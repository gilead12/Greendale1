export default class SoundManager {
  private static instance: SoundManager;
  private game: Phaser.Game | null = null;
  private sounds: Map<string, Phaser.Sound.BaseSound> = new Map();
  private masterVolume: number = 0.7;
  private isMuted: boolean = false;

  private constructor() {}

  public static getInstance(): SoundManager {
    if (!SoundManager.instance) {
      SoundManager.instance = new SoundManager();
    }
    return SoundManager.instance;
  }

  public initialize(game: Phaser.Game): void {
    this.game = game;
  }

  public loadSounds(scene: Phaser.Scene): void {
    if (!scene) return;

    try {
      // Check if the scene has set a path to "assets"
      // If so, use relative paths, otherwise use full paths
      const currentPath = (scene.load as any).path || '';
      const isAssetsPath = currentPath.includes('assets');
      
      const pickupPath = isAssetsPath ? 'sounds/pickup.mp3' : 'assets/sounds/pickup.mp3';
      const playPath = isAssetsPath ? 'sounds/play.mp3' : 'assets/sounds/play.mp3';
      const buttonPath = isAssetsPath ? 'sounds/button.mp3' : 'assets/sounds/button.mp3';
      const closePath = isAssetsPath ? 'sounds/close.mp3' : 'assets/sounds/close.mp3';
      const confirmationPath = isAssetsPath ? 'sounds/confirmation.mp3' : 'assets/sounds/confirmation.mp3';
      
      // Load pickup sound
      scene.load.audio('pickup', pickupPath);
      // Load play button sound
      scene.load.audio('play', playPath);
      // Load general button sound
      scene.load.audio('button', buttonPath);
      // Load close sound
      scene.load.audio('close', closePath);
      // Load confirmation sound
      scene.load.audio('confirmation', confirmationPath);

    } catch (error) {
      // console.warn('🔊 SoundManager: Error loading sounds:', error);
    }
  }

  public playPickupSound(): void {
    if (this.isMuted || !this.game) return;

    try {
      // Use the scene's sound manager to play the sound
      const scene = this.game.scene.getScene('Game');
      if (scene && scene.sound) {
        scene.sound.play('pickup', {
          volume: this.masterVolume,
          loop: false
        });

      }
    } catch (error) {
      // console.warn('🔊 SoundManager: Error playing pickup sound:', error);
    }
  }

  public playButtonSound(): void {
    if (this.isMuted || !this.game) return;

    try {
      // Use the scene's sound manager to play the sound
      const scene = this.game.scene.getScene('MainMenu');
      if (scene && scene.sound) {
        scene.sound.play('play', {
          volume: this.masterVolume,
          loop: false
        });

      }
    } catch (error) {
      // console.warn('🔊 SoundManager: Error playing play button sound:', error);
    }
  }

  public playGeneralButtonSound(): void {
    if (this.isMuted || !this.game) return;

    try {
      // Try to get the current active scene
      const currentScene = this.game.scene.getScene('Game') || 
                          this.game.scene.getScene('MainMenu') || 
                          this.game.scene.getScene('HUD') ||
                          this.game.scene.getScene('GameOver');
      
      if (currentScene && currentScene.sound) {
        currentScene.sound.play('button', {
          volume: this.masterVolume,
          loop: false
        });
      }
    } catch (error) {
      // console.warn('🔊 SoundManager: Error playing general button sound:', error);
    }
  }

  public playCloseSound(): void {
    if (this.isMuted || !this.game) return;

    try {
      // Try to get the current active scene
      const currentScene = this.game.scene.getScene('Game') || 
                          this.game.scene.getScene('MainMenu') || 
                          this.game.scene.getScene('HUD') ||
                          this.game.scene.getScene('GameOver');
      
      if (currentScene && currentScene.sound) {
        currentScene.sound.play('close', {
          volume: this.masterVolume,
          loop: false
        });
      }
    } catch (error) {
      // console.warn('🔊 SoundManager: Error playing close sound:', error);
    }
  }

  public playConfirmationSound(): void {
    if (this.isMuted || !this.game) return;

    try {
      // Try to get the current active scene
      const currentScene = this.game.scene.getScene('Game') || 
                          this.game.scene.getScene('MainMenu') || 
                          this.game.scene.getScene('HUD') ||
                          this.game.scene.getScene('GameOver');
      
      if (currentScene && currentScene.sound) {
        currentScene.sound.play('confirmation', {
          volume: this.masterVolume,
          loop: false
        });
      }
    } catch (error) {
      // console.warn('🔊 SoundManager: Error playing confirmation sound:', error);
    }
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public mute(): void {
    this.isMuted = true;
  }

  public unmute(): void {
    this.isMuted = false;
  }

  public isSoundMuted(): boolean {
    return this.isMuted;
  }
} 