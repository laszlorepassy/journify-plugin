import { App, TFile, getFrontMatterInfo } from 'obsidian';
import { tr } from '../i18n';

/** Total character budget of the popup, shared between the notes of the day. */
const PREVIEW_CHARS = 200;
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

    constructor(private app: App) {}

    async show(anchor: HTMLElement, notes: TFile[]) {
        if (anchor === this.anchor) return;
        this.hide();
        this.anchor = anchor;
        const limit = Math.floor(PREVIEW_CHARS / notes.length);
        const texts = await Promise.all(notes.map(note => noteStart(this.app, note, limit)));
        // The pointer may have moved on while the notes were read.
        if (this.anchor !== anchor || !anchor.isConnected) return;

        const el = anchor.doc.body.createDiv({ cls: 'journify-tile-popup' });
        for (const text of texts) el.createDiv({ text: text || tr('(empty note)', '(üres bejegyzés)') });

        const rect = anchor.getBoundingClientRect();
        const below = rect.bottom + GAP;
        const fits = below + el.offsetHeight <= anchor.win.innerHeight;
        el.setCssStyles({
            left: `${Math.max(0, Math.min(rect.left, anchor.win.innerWidth - el.offsetWidth - GAP))}px`,
            top: `${fits ? below : Math.max(0, rect.top - el.offsetHeight - GAP)}px`
        });
        this.el = el;
    }

    hide() {
        this.el?.remove();
        this.el = null;
        this.anchor = null;
    }
}
