/// <reference types="vite/client" />

import type { NeuroMusicAPI } from '../../electron/preload';

declare global {
  interface Window {
    neuroMusic: NeuroMusicAPI;
  }
}

export {};
