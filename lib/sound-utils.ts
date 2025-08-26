// Utility function to play button sound effects in React components
export const playButtonSound = () => {
  try {
    // Check if we're in a browser environment
    if (typeof window !== 'undefined') {
      // Try to access the game's SoundManager if available
      const game = (window as any).game;
      if (game && game.scene && game.scene.getScene) {
        // Try to get the SoundManager from the game
        const SoundManager = require('../game/managers/SoundManager').default;
        if (SoundManager && SoundManager.getInstance) {
          SoundManager.getInstance().playGeneralButtonSound();
          return;
        }
      }
      
      // Fallback: Create and play audio directly
      const audio = new Audio('/assets/sounds/button.mp3');
      audio.volume = 0.7; // Match the game's master volume
      audio.play().catch(() => {
        // Silently fail if audio can't be played
      });
    }
  } catch (error) {
    // Silently fail if sound can't be played
    console.warn('Could not play button sound:', error);
  }
};

// Utility function to play close sound effects in React components
export const playCloseSound = () => {
  try {
    // Check if we're in a browser environment
    if (typeof window !== 'undefined') {
      // Try to access the game's SoundManager if available
      const game = (window as any).game;
      if (game && game.scene && game.scene.getScene) {
        // Try to get the SoundManager from the game
        const SoundManager = require('../game/managers/SoundManager').default;
        if (SoundManager && SoundManager.getInstance) {
          SoundManager.getInstance().playCloseSound();
          return;
        }
      }
      
      // Fallback: Create and play audio directly
      const audio = new Audio('/assets/sounds/close.mp3');
      audio.volume = 0.7; // Match the game's master volume
      audio.play().catch(() => {
        // Silently fail if audio can't be played
      });
    }
  } catch (error) {
    // Silently fail if sound can't be played
    console.warn('Could not play close sound:', error);
  }
};

// Utility function to play confirmation sound effects in React components
export const playConfirmationSound = () => {
  try {
    // Check if we're in a browser environment
    if (typeof window !== 'undefined') {
      // Try to access the game's SoundManager if available
      const game = (window as any).game;
      if (game && game.scene && game.scene.getScene) {
        // Try to get the SoundManager from the game
        const SoundManager = require('../game/managers/SoundManager').default;
        if (SoundManager && SoundManager.getInstance) {
          SoundManager.getInstance().playConfirmationSound();
          return;
        }
      }
      
      // Fallback: Create and play audio directly
      const audio = new Audio('/assets/sounds/confirmation.mp3');
      audio.volume = 0.7; // Match the game's master volume
      audio.play().catch(() => {
        // Silently fail if audio can't be played
      });
    }
  } catch (error) {
    // Silently fail if sound can't be played
    console.warn('Could not play confirmation sound:', error);
  }
}; 