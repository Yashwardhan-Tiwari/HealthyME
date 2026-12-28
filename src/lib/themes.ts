import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { ThemeId } from '../types';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  tagline: string;
  bg: string;
  surface: string;
  primary: string;
  accent: string;
  isLight: boolean;
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'obsidian',
    name: 'Obsidian',
    tagline: 'Crisp dark hostel default',
    bg: '#0b0f17',
    surface: '#121826',
    primary: '#22d3ee',
    accent: '#a78bfa',
    isLight: false
  },
  {
    id: 'daylight',
    name: 'Daylight',
    tagline: 'High-contrast clean light',
    bg: '#f6f7fb',
    surface: '#ffffff',
    primary: '#0284c7',
    accent: '#7c3aed',
    isLight: true
  },
  {
    id: 'cyber',
    name: 'Cyber',
    tagline: 'Futuristic sci-fi HUD',
    bg: '#050814',
    surface: '#0b1124',
    primary: '#00f5d4',
    accent: '#ff2a85',
    isLight: false
  },
  {
    id: 'ember',
    name: 'Ember',
    tagline: 'Intense heavy-set warmth',
    bg: '#110b09',
    surface: '#1b120f',
    primary: '#fb923c',
    accent: '#ef4444',
    isLight: false
  },
  {
    id: 'moss',
    name: 'Moss',
    tagline: 'Calm recovery palette',
    bg: '#0d1412',
    surface: '#141f1b',
    primary: '#52d1a0',
    accent: '#a3e635',
    isLight: false
  },
  {
    id: 'haunt',
    name: 'Haunt',
    tagline: 'Spooky violet & pumpkin',
    bg: '#0e0a14',
    surface: '#171021',
    primary: '#c084fc',
    accent: '#fb923c',
    isLight: false
  }
];

export async function applyThemeToDocument(
  themeId: ThemeId,
  customPrimary?: string,
  customAccent?: string
): Promise<void> {
  const meta = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const root = document.documentElement;
  root.setAttribute('data-theme', meta.id);

  if (customPrimary) {
    root.style.setProperty('--color-primary', customPrimary);
  } else {
    root.style.removeProperty('--color-primary');
  }

  if (customAccent) {
    root.style.setProperty('--color-accent', customAccent);
  } else {
    root.style.removeProperty('--color-accent');
  }

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', meta.bg);
  }

  // Keep Android status bar legible and non-overlapping on every theme
  if (Capacitor.isNativePlatform()) {
    try {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.setBackgroundColor({ color: meta.bg });
      await StatusBar.setStyle({
        style: meta.isLight ? Style.Light : Style.Dark
      });
    } catch {
      // Ignore if running in an environment where StatusBar plugin isn't active
    }
  }
}
