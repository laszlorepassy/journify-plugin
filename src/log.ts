import { Notice } from 'obsidian';

export function logError(message: string, error?: unknown) {
    const text = error === undefined ? message : `${message}: ${String(error)}`;
    console.error(`[Journify] ${text}`);
    new Notice(text);
}
