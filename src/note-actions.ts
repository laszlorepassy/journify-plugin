import { App, Notice, TFile, moment, normalizePath } from 'obsidian';
import type Journify from './main';
import { DAY, NoteConfig, getNoteConfig } from './daily-notes';
import { tr } from './i18n';
import { logError } from './log';

const VIEW_STATE = {
    reading: { mode: 'preview', source: false },
    live: { mode: 'source', source: false },
    source: { mode: 'source', source: true }
};

/** Reveals the note if it is already open, otherwise opens it (in a new tab on request). */
export async function openNote(plugin: Journify, note: TFile, { newTab = false, isNew = false } = {}) {
    const { workspace } = plugin.app;
    if (!newTab) {
        const open = workspace.getLeavesOfType('markdown').find(leaf => leaf.getViewState().state?.file === note.path);
        if (open) {
            await workspace.revealLeaf(open);
            return;
        }
    }
    const leaf = workspace.getLeaf(newTab ? 'tab' : false);
    await leaf.openFile(note, isNew ? { state: VIEW_STATE[plugin.settings.newNoteMode] } : undefined);
}

/** Opens each note in its own new tab; the last one becomes the active tab. */
export async function openNotesInNewTabs(app: App, notes: TFile[]) {
    for (let i = 0; i < notes.length; i++) {
        await app.workspace.getLeaf('tab').openFile(notes[i], { active: i === notes.length - 1 });
    }
}

export function findTemplate(app: App, path: string): TFile | null {
    if (!path) return null;
    return app.vault.getFileByPath(normalizePath(/\.md$/i.test(path) ? path : `${path}.md`));
}

// Same placeholders as the core Templates plugin.
function fillTemplate(text: string, date: moment.Moment, title: string, config: NoteConfig) {
    return text.replace(/{{\s*(date|time|title)\s*(?::(.*?))?}}/gi, (_match, name: string, format?: string) => {
        const key = name.toLowerCase();
        if (key === 'title') return title;
        return date.format(format?.trim() || (key === 'date' ? config.dateFormat : config.timeFormat));
    });
}

const pending = new Map<string, Promise<{ note: TFile; created: boolean }>>();

async function createIfMissing(
    app: App,
    path: string,
    date: moment.Moment,
    template: TFile | null,
    config: NoteConfig
) {
    const existing = app.vault.getFileByPath(path);
    if (existing) return { note: existing, created: false };

    const slash = path.lastIndexOf('/');
    if (slash !== -1) {
        const folder = path.slice(0, slash);
        if (!app.vault.getFolderByPath(folder)) await app.vault.createFolder(folder);
    }
    const title = path.slice(slash + 1, -'.md'.length);
    const content = template ? fillTemplate(await app.vault.cachedRead(template), date, title, config) : '';
    const note = await app.vault.create(path, content, { ctime: date.valueOf() });
    return { note, created: true };
}

/** The default note of a date (no title after the date), created from the template if it does not exist. */
export function ensureDailyNote(plugin: Journify, date: moment.Moment, template?: TFile | null) {
    const { app } = plugin;
    const config = getNoteConfig(app, plugin.settings);
    const path = normalizePath(`${config.folder}${date.format(config.format)}.md`);

    // A double click must not try to create the same file twice.
    let result = pending.get(path);
    if (!result) {
        const chosen = template === undefined ? findTemplate(app, config.template) : template;
        result = createIfMissing(app, path, date, chosen, config).finally(() => pending.delete(path));
        pending.set(path, result);
    }
    return result;
}

/** Runs an action on today's notes and reports its failure. */
export function runToday(action: (plugin: Journify) => Promise<void>, plugin: Journify) {
    void action(plugin).catch(error =>
        logError(tr("Could not open today's note", 'A mai bejegyzés nem nyitható meg'), error)
    );
}

/** Opens today's default note, creating it if needed. */
export async function openDefaultTodayNote(plugin: Journify) {
    const { note, created } = await ensureDailyNote(plugin, moment());
    await openNote(plugin, note, { isNew: created });
}

/** Opens every note of today, each in a new tab; creates the default one if there is none. */
export async function openTodayNotes(plugin: Journify) {
    const notes = plugin.index.byDay().get(moment().format(DAY));
    if (notes) await openNotesInNewTabs(plugin.app, notes);
    else await openDefaultTodayNote(plugin);
}

export async function createNoteFor(plugin: Journify, date: moment.Moment, template: TFile | null) {
    const { note, created } = await ensureDailyNote(plugin, date, template);
    if (!created && template)
        new Notice(
            tr(
                'The note already exists, the template was not applied.',
                'A bejegyzés már létezik, a sablont nem alkalmaztuk.'
            )
        );
    await openNote(plugin, note, { isNew: created });
}
