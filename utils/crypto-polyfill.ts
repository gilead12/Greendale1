// Polyfill for crypto.randomUUID in browser environments
if (typeof window !== "undefined" && !window.crypto?.randomUUID) {
  // Ensure crypto object exists
  if (!window.crypto) {
    (window as any).crypto = {};
  }

  // Add randomUUID polyfill
  (window.crypto as any).randomUUID = function () {
    // Generate a UUID v4
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  };
}

// For Node.js environments (SSR)
if (typeof global !== "undefined" && !global.crypto?.randomUUID) {
  try {
    const crypto = require("crypto");
    if (!global.crypto) {
      (global as any).crypto = crypto;
    }
    if (!global.crypto.randomUUID) {
      (global.crypto as any).randomUUID =
        crypto.randomUUID ||
        function () {
          return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
            const r = (Math.random() * 16) | 0;
            const v = c === "x" ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
        };
    }
  } catch (e) {
    // Fallback if crypto module is not available
    if (!global.crypto) {
      (global as any).crypto = {};
    }
    (global.crypto as any).randomUUID = function () {
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
      });
    };
  }
}

// IndexedDB polyfill for server-side rendering
if (typeof global !== "undefined" && typeof global.indexedDB === "undefined") {
  (global as any).indexedDB = {
    open: () => ({
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      result: null,
    }),
    deleteDatabase: () => {},
    cmp: () => 0,
  };
}

// Also polyfill for globalThis if needed
if (typeof globalThis !== "undefined" && typeof globalThis.indexedDB === "undefined") {
  (globalThis as any).indexedDB = {
    open: () => ({
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      result: null,
    }),
    deleteDatabase: () => {},
    cmp: () => 0,
  };
}

export {};
