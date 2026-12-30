import { Component, Keymap, MarkdownRenderer, TFile, getFrontMatterInfo } from 'obsidian';
import { moment } from '../moment';
import { MonthListScreen } from './screen';
import { DAY } from '../daily-notes';
import { bannerImage } from '../media';
import { lazyObserver } from '../thumbnails';
import { openNote } from '../note-actions';
import { LANG, tr } from '../i18n';
import { logError } from '../log';

interface Entry {
    note: TFile;
    el: HTMLElement;
    mtime: number;
    content: Component | null;
}

/** Every note of a month in full, oldest first. */
export class ReaderScreen extends MonthListScreen {
    private entries = new Map<TFile, Entry>();
    private observer: IntersectionObserver | null = null;
    private month: string | null = null;
    private pinned: Component | null = null;

    onload() {
        this.bodyEl.addClass('journify-reader');
        this.observer = lazyObserver(this.view.contentEl, el => {
            const entry = [...this.entries.values()].find(candidate => candidate.el === el);
            if (entry) this.renderEntry(entry);
        });
        this.register(() => this.observer?.disconnect());
        this.render();
    }

    render() {
        const byMonth = this.view.plugin.index.byMonth();
        const month = this.pageMonths([...byMonth.keys()].reverse());

        if (month !== this.month) {
            this.month = month;
            for (const entry of this.entries.values()) this.removeEntry(entry);
            this.bodyEl.empty();
            this.view.contentEl.scrollTop = 0;
        }
        if (!month) {
            this.bodyEl.setText(tr('No daily notes yet.', 'Még nincs napi bejegyzés.'));
            return;
        }

        const notes = byMonth.get(month) ?? [];
        const present = new Set(notes.map(([, note]) => note));
        for (const entry of this.entries.values()) {
            if (!present.has(entry.note)) this.removeEntry(entry);
        }

        // Only new and changed entries are rebuilt, so the scroll position stays.
        let previous: HTMLElement | null = null;
        for (const [day, note] of notes) {
            let entry = this.entries.get(note);
            if (!entry) {
                entry = this.createEntry(day, note);
                this.bodyEl.insertBefore(entry.el, previous ? previous.nextSibling : this.bodyEl.firstChild);
                this.observer?.observe(entry.el);
            } else {
                entry.el.dataset.day = day;
                entry.el.querySelector('.journify-entry-title')?.setText(this.entryTitle(day, note));
                if (entry.content && entry.mtime !== note.stat.mtime) this.renderEntry(entry);
                // A rename can move a note to another day.
                const expected: ChildNode | null = previous ? previous.nextSibling : this.bodyEl.firstChild;
                if (entry.el !== expected) this.bodyEl.insertBefore(entry.el, expected);
            }
            previous = entry.el;
        }
    }

    /** Scrolls to the latest entry that is not after today. */
    protected scrollToToday() {
        const today = moment().format(DAY);
        const target = this.bodyEl
            .findAll('.journify-entry')
            .filter(el => (el.dataset.day ?? '') <= today)
            .pop();
        if (!target) return;

        this.pin(target);
    }

    // The entries above are rendered only now and their images arrive later, so the target is held at the top
    // until the layout settles or the user takes over.
    private pin(target: HTMLElement) {
        const { contentEl, headerEl } = this.view;
        if (this.pinned) this.removeChild(this.pinned);
        const pinned = (this.pinned = this.addChild(new Component()));
        // The sticky header covers the top of the view, so the target sits below it.
        const align = () => {
            contentEl.scrollTop += target.getBoundingClientRect().top - headerEl.getBoundingClientRect().bottom;
        };
        const observer = new (contentEl.win as typeof window).ResizeObserver(align);
        observer.observe(this.bodyEl);
        pinned.register(() => observer.disconnect());
        const release = () => this.removeChild(pinned);
        for (const type of ['wheel', 'pointerdown', 'keydown'] as const)
            pinned.registerDomEvent(this.view.containerEl, type, release);
        pinned.registerInterval(window.setTimeout(release, 3000));
        align();
    }

    private entryTitle(day: string, note: TFile) {
        const date = new Intl.DateTimeFormat(LANG, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            weekday: 'long'
        }).format(moment(day, DAY).toDate());
        return `${date} · ${note.basename}`;
    }

    private createEntry(day: string, note: TFile): Entry {
        const el = createEl('article', { cls: 'journify-entry', attr: { 'data-day': day } });
        const title = el.createEl('button', { cls: 'journify-entry-title', text: this.entryTitle(day, note) });
        title.onclick = evt => void openNote(this.view.plugin, note, { newTab: !!Keymap.isModEvent(evt) });
        el.createDiv({ cls: 'journify-entry-body is-pending' });
        const entry = { note, el, mtime: 0, content: null };
        this.entries.set(note, entry);
        return entry;
    }

    private removeEntry(entry: Entry) {
        this.observer?.unobserve(entry.el);
        if (entry.content) this.removeChild(entry.content);
        entry.el.remove();
        this.entries.delete(entry.note);
    }

    private renderEntry(entry: Entry) {
        const { app, settings } = this.view.plugin;
        const { note } = entry;
        const previous = entry.content;
        const content = this.addChild(new Component());
        entry.content = content;
        entry.mtime = note.stat.mtime;

        const body = createDiv({ cls: 'journify-entry-body markdown-rendered' });
        const banner = settings.calDisableBanners ? null : bannerImage(app, note);
        if (banner) {
            const src = typeof banner === 'string' ? banner : app.vault.getResourcePath(banner);
            body.createEl('img', { cls: 'journify-entry-banner', attr: { src, alt: '' } });
        }
        content.registerDomEvent(body, 'click', evt => {
            const link = (evt.target as Element).closest('a.internal-link');
            const href = link?.getAttribute('data-href');
            if (!href) return;
            evt.preventDefault();
            void app.workspace.openLinkText(href, note.path, Keymap.isModEvent(evt));
        });

        void app.vault
            .cachedRead(note)
            .then(async text => {
                const target = body.createDiv();
                await MarkdownRenderer.render(
                    app,
                    text.slice(getFrontMatterInfo(text).contentStart),
                    target,
                    note.path,
                    content
                );
                // Checkboxes would not be saved from here.
                target.findAll('input[type="checkbox"]').forEach(box => box.setAttr('disabled', 'true'));
                // A newer render may have started meanwhile.
                if (entry.content !== content) return;
                entry.el.querySelector('.journify-entry-body')?.replaceWith(body);
                if (previous) this.removeChild(previous);
            })
            .catch(error => logError(tr('Could not show the note', 'A bejegyzés nem jeleníthető meg'), error));
    }
}
