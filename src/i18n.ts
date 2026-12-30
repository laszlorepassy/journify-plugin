import { getLanguage } from 'obsidian';

// Hungarian when Obsidian runs in Hungarian, English otherwise.
export const LANG: 'hu' | 'en' = getLanguage() === 'hu' ? 'hu' : 'en';

export const tr = (en: string, hu: string) => (LANG === 'hu' ? hu : en);
