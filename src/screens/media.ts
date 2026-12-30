import { Keymap, TFile } from 'obsidian';
import { MonthListScreen } from './screen';
import { IMAGE_EXTENSIONS, MEDIA_EXTENSIONS, embeddedFiles } from '../media';
import { lazyObserver } from '../thumbnails';
import { openNote } from '../note-actions';
import { tr } from '../i18n';

const THUMBNAIL_SIZE = 400;

export class MediaScreen extends MonthListScreen {
    private observer: IntersectionObserver | null = null;
    private signature = '';

    onload() {
        this.register(() => this.observer?.disconnect());
        this.render();
    }

    /** Scrolls so the tile of a day sits just below the sticky header. */
    protected scrollToDay(day: string, fallbackToEarliest: boolean) {
        const target = this.dayTarget(this.bodyEl.findAll('.journify-media-tile'), day, fallbackToEarliest);
        if (!target) return;

        const { contentEl, headerEl } = this.view;
        contentEl.scrollTop += target.getBoundingClientRect().top - headerEl.getBoundingClientRect().bottom;
    }

    render() {
        // Every file once per month, with the first note that embeds it.
        const months = new Map<string, Map<TFile, TFile>>();
        for (const [month, notes] of this.view.plugin.index.byMonth()) {
            const items = new Map<TFile, TFile>();
            for (const [, note] of notes) {
                for (const file of embeddedFiles(this.view.plugin.app, note, MEDIA_EXTENSIONS)) {
                    if (!items.has(file)) items.set(file, note);
                }
            }
            if (items.size > 0) months.set(month, items);
        }
        const month = this.pageMonths([...months.keys()].reverse());
        const items = month ? [...(months.get(month) ?? [])] : [];
        if (this.view.plugin.settings.newestFirst) items.reverse();

        // An unchanged grid is kept, so editing a note does not move the scroll position.
        const signature = `${month}\n${items.map(([file, note]) => `${file.path}:${file.stat.mtime}:${note.path}`).join('\n')}`;
        if (signature === this.signature) return;
        this.signature = signature;

        this.observer?.disconnect();
        this.bodyEl.empty();
        if (!month) {
            this.bodyEl.createEl('p', {
                cls: 'journify-empty',
                text: tr('No media in the daily notes.', 'Nincs média a napi jegyzetekben.')
            });
            return;
        }

        const grid = this.bodyEl.createDiv({ cls: 'journify-media-grid' });
        const images = new Map<Element, TFile>();
        this.observer = lazyObserver(this.view.contentEl, tile => {
            const file = images.get(tile);
            if (!file) return;
            void this.view.plugin.thumbnails.url(file, THUMBNAIL_SIZE).then(url => {
                tile.createEl('img', { attr: { src: url, alt: file.name, decoding: 'async' } });
            });
        });

        for (const [file, note] of items) {
            const tile = grid.createEl('button', {
                cls: 'journify-media-tile',
                attr: {
                    title: note.basename,
                    'aria-label': file.name,
                    'data-day': this.view.plugin.index.dayOf(note) ?? ''
                }
            });
            const open = (evt: MouseEvent) =>
                void openNote(this.view.plugin, note, { newTab: evt.button === 1 || !!Keymap.isModEvent(evt) });
            tile.onclick = open;
            tile.onauxclick = evt => {
                if (evt.button === 1) open(evt);
            };

            const extension = file.extension.toLowerCase();
            if (IMAGE_EXTENSIONS.has(extension)) {
                images.set(tile, file);
                this.observer.observe(tile);
            } else {
                const label = tile.createSpan({ cls: 'journify-media-file', text: extension.toUpperCase() });
                label.createEl('br');
                label.appendText(file.basename);
            }
        }
    }
}
