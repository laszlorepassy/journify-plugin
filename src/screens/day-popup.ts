import { App, TFile, getFrontMatterInfo } from 'obsidian';
import { openNotesInNewTabs } from '../note-actions';
import { logError } from '../log';
import { tr } from '../i18n';

/** Total character budget of the popup, shared between the notes of the day. */
const PREVIEW_CHARS = 200;
/** Delay before an open popup hides or moves to another day, so the pointer can cross neighbouring days. */
const SWITCH_DELAY_MS = 300;
const GAP = 6;

// Note text as it reads, without Obsidian and Markdown syntax (frontmatter, embeds, links, heading and list marks).
function plainPreview(raw: string): string {
    return raw
        .slice(getFrontMatterInfo(raw).contentStart)
        .replace(/!\[\[[^\]]*\]\]/g, ' ')
        .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/gm, '')
        .replace(/[*_`~]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

export async function noteStart(app: App, note: TFile, length: number): Promise<string> {
    return plainPreview(await app.vault.cachedRead(note))
        .slice(0, length)
        .trim();
}

export class DayPopup {
    private el: HTMLElement | null = null;
    private anchor: HTMLElement | null = null;
    // The day whose popup replaces the open one once the delay has passed.
    private pending: HTMLElement | null = null;
    private timer = 0;

    constructor(private app: App) {}

    // The pointer is over a day with notes.
    async show(anchor: HTMLElement, notes: TFile[]) {
        if (anchor === this.anchor) {
            this.cancel();
            return;
        }
        if (!this.el) {
            await this.open(anchor, notes);
            return;
        }
        if (this.pending === anchor) return;
        this.cancel();
        this.pending = anchor;
        this.timer = window.setTimeout(() => {
            this.pending = null;
            this.open(anchor, notes).catch(error => console.warn('[Journify] Could not load day preview', error));
        }, SWITCH_DELAY_MS);
    }

    // The pointer left a day or the popup, or is over an empty day: an open popup hides after the delay.
    leave() {
        if (!this.el) {
            this.hide();
            return;
        }
        this.cancel();
        this.timer = window.setTimeout(() => this.hide(), SWITCH_DELAY_MS);
    }

    private async open(anchor: HTMLElement, notes: TFile[]) {
        this.hide();
        this.anchor = anchor;
        const limit = Math.floor(PREVIEW_CHARS / notes.length);
        const texts = await Promise.all(notes.map(note => noteStart(this.app, note, limit)));
        // The pointer may have moved on while the notes were read.
        if (this.anchor !== anchor || !anchor.isConnected) return;

        const el = anchor.doc.body.createDiv({ cls: 'journify-tile-popup' });
        // The pointer may move into the popup, which keeps it open.
        el.addEventListener('mouseenter', () => this.cancel());
        el.addEventListener('mouseleave', () => this.leave());
        notes.forEach((note, i) => {
            const entry = el.createDiv({ cls: 'journify-tile-entry' });
            entry.createDiv({ cls: 'journify-tile-title', text: note.basename });
            entry.createDiv({ text: texts[i] || tr('(empty note)', '(üres bejegyzés)') });
            entry.addEventListener('click', () => {
                this.hide();
                void openNotesInNewTabs(this.app, [note]).catch(error =>
                    logError(tr('Could not open the note', 'A bejegyzés nem nyitható meg'), error)
                );
            });
        });

        const rect = anchor.getBoundingClientRect();
        const below = rect.bottom + GAP;
        const fits = below + el.offsetHeight <= anchor.win.innerHeight;
        el.setCssStyles({
            left: `${Math.max(0, Math.min(rect.left, anchor.win.innerWidth - el.offsetWidth - GAP))}px`,
            top: `${fits ? below : Math.max(0, rect.top - el.offsetHeight - GAP)}px`
        });
        this.el = el;
    }

    // Cancels a pending hide or switch, as the pointer is back over the popup or its day.
    private cancel() {
        window.clearTimeout(this.timer);
        this.pending = null;
    }

    // Immediate: click, re-render and unload.
    hide() {
        this.cancel();
        this.el?.remove();
        this.el = null;
        this.anchor = null;
    }
}
