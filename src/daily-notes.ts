import { App, TFile, normalizePath } from 'obsidian';
import { moment } from './moment';
import type { JournifySettings } from './settings';

export const DAY = 'YYYY-MM-DD';
export const MONTH = 'YYYY-MM';

export interface NoteConfig {
    /** Empty for the vault root, otherwise ends with a slash. */
    folder: string;
    format: string;
    template: string;
    templateFolder: string;
    dateFormat: string;
    timeFormat: string;
}

interface CorePluginOptions {
    folder?: string;
    format?: string;
    template?: string;
    dateFormat?: string;
    timeFormat?: string;
}

interface InternalApp {
    internalPlugins?: { getPluginById(id: string): { instance?: { options?: CorePluginOptions } } | null };
}

// The core Daily notes and Templates settings, with Journify's overrides applied.
export function getNoteConfig(app: App, settings: JournifySettings): NoteConfig {
    const plugins = (app as unknown as InternalApp).internalPlugins;
    const daily = plugins?.getPluginById('daily-notes')?.instance?.options ?? {};
    const templates = plugins?.getPluginById('templates')?.instance?.options ?? {};

    const format = (settings.overrideFormat ? settings.overriddenFormat : daily.format) || DAY;
    const rawFolder = ((settings.overrideFolder ? settings.overriddenFolder : daily.folder) ?? '').trim();
    const folder = rawFolder ? normalizePath(rawFolder) : '';

    return {
        folder: folder && folder !== '/' ? `${folder}/` : '',
        format,
        template: daily.template?.trim() ?? '',
        templateFolder: templates.folder?.trim() ?? '',
        dateFormat: templates.dateFormat || DAY,
        timeFormat: templates.timeFormat || 'HH:mm'
    };
}

/** The day ('YYYY-MM-DD') of a daily note path, or null. A title after the date and a space is allowed. */
export function parseDay(path: string, { folder, format }: NoteConfig): string | null {
    if (!path.startsWith(folder) || !path.endsWith('.md')) return null;
    let name = path.slice(folder.length, -'.md'.length);
    for (;;) {
        const date = moment(name, format, true);
        if (date.isValid()) return date.format(DAY);
        const space = name.lastIndexOf(' ');
        if (space <= 0) return null;
        name = name.slice(0, space);
    }
}

/** Every daily note of the vault, parsed once and kept up to date by the vault events. */
export class DailyNoteIndex {
    private days = new Map<TFile, string>();
    private grouped: Map<string, TFile[]> | null = null;
    private configKey = '';

    constructor(
        private app: App,
        private getConfig: () => NoteConfig
    ) {}

    // Rescans the vault only when the folder or the date format has changed.
    private sync(): NoteConfig {
        const config = this.getConfig();
        const key = `${config.folder}\n${config.format}`;
        if (key !== this.configKey) {
            this.configKey = key;
            this.days.clear();
            this.grouped = null;
            for (const file of this.app.vault.getMarkdownFiles()) this.put(file, config);
        }
        return config;
    }

    private put(file: TFile, config: NoteConfig): boolean {
        const day = parseDay(file.path, config);
        if (day === null) return false;
        this.days.set(file, day);
        this.grouped = null;
        return true;
    }

    /** Adds a new or renamed file. Returns true if the index changed. */
    update(file: TFile): boolean {
        const config = this.sync();
        const removed = this.remove(file);
        return this.put(file, config) || removed;
    }

    remove(file: TFile): boolean {
        if (!this.days.delete(file)) return false;
        this.grouped = null;
        return true;
    }

    dayOf(file: TFile): string | undefined {
        this.sync();
        return this.days.get(file);
    }

    /** Notes grouped by day; days ascending, the notes of a day by name. */
    byDay(): Map<string, TFile[]> {
        this.sync();
        if (!this.grouped) {
            const sorted = [...this.days].sort(
                ([fileA, dayA], [fileB, dayB]) =>
                    dayA.localeCompare(dayB) || fileA.basename.localeCompare(fileB.basename)
            );
            this.grouped = new Map();
            for (const [file, day] of sorted) {
                const notes = this.grouped.get(day);
                if (notes) notes.push(file);
                else this.grouped.set(day, [file]);
            }
        }
        return this.grouped;
    }

    /** Every note with its day, grouped by month; oldest first. */
    byMonth(): Map<string, [string, TFile][]> {
        const months = new Map<string, [string, TFile][]>();
        for (const [day, notes] of this.byDay()) {
            const month = day.slice(0, MONTH.length);
            let list = months.get(month);
            if (!list) months.set(month, (list = []));
            for (const note of notes) list.push([day, note]);
        }
        return months;
    }
}
