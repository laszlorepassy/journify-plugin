import { Menu, Platform, TFile } from 'obsidian';
import { moment } from '../moment';
import { Screen, renderPager } from './screen';
import { DayPopup, noteStart } from './day-popup';
import { DAY, MONTH } from '../daily-notes';
import { ImageSource, IMAGE_EXTENSIONS, bannerImage, embeddedFiles } from '../media';
import { openNotesInNewTabs } from '../note-actions';
import { LANG, tr } from '../i18n';
import { logError } from '../log';

const DOUBLE_CLICK_DELAY_MS = 300;
const THUMBNAIL_SIZE = 256;

// First weekday and weekend days, 0 = Sunday.
const CALENDARS = {
    iso8601: { start: 1, weekend: [0, 6] },
    gregory: { start: 0, weekend: [0, 6] },
    hebrew: { start: 0, weekend: [5, 6] },
    islamic: { start: 6, weekend: [5, 6] }
};

interface Rotation {
    img: HTMLImageElement;
    images: ImageSource[];
    index: number;
}

export class CalendarScreen extends Screen {
    private gridEl = this.el.createDiv({ cls: 'journify-calendar' });
    private popup = new DayPopup(this.view.plugin.app);
    private rotations: Rotation[] = [];
    private clickTimer = 0;
    private today = '';

    onload() {
        const { settings } = this.view.plugin;
        this.registerDomEvent(this.gridEl, 'click', evt => this.onClick(evt));
        this.registerDomEvent(this.gridEl, 'dblclick', evt => this.onDoubleClick(evt));
        // Touch devices have no hover: a tap would leave the popup stuck on screen.
        if (!Platform.isMobile) {
            this.registerDomEvent(this.gridEl, 'mouseover', evt => this.onHover(evt));
            this.registerDomEvent(this.gridEl, 'mouseleave', () => this.popup.leave());
        }
        // "Today" moves at midnight.
        this.registerInterval(
            window.setInterval(() => {
                if (moment().format(DAY) !== this.today) this.render();
            }, 60_000)
        );
        if (settings.calRotateImages) {
            const interval = Math.max(250, settings.calImageRotationInterval * 1000);
            this.registerInterval(window.setInterval(() => this.rotate(), interval));
        }
        this.register(() => {
            window.clearTimeout(this.clickTimer);
            this.popup.hide();
        });
        this.render();
    }

    render() {
        const { plugin } = this.view;
        const { settings } = plugin;
        const month = moment(this.view.month, MONTH);
        const { start, weekend } = CALENDARS[settings.calendarType] ?? CALENDARS.iso8601;
        const byDay = plugin.index.byDay();
        this.today = moment().format(DAY);
        this.popup.hide();
        this.rotations = [];

        renderPager(this.view.pagerEl, {
            month: this.view.month,
            hasPrevious: true,
            hasNext: !settings.disableFuture || this.view.month < moment().format(MONTH),
            onStep: by => this.showMonth(month.clone().add(by, 'months').format(MONTH)),
            onToday: () => {
                this.view.selected = moment().format(DAY);
                this.showMonth(moment().format(MONTH));
            },
            jump: {
                // The selected day if it is in the shown month, otherwise the first day of the month.
                value: this.view.selected.startsWith(this.view.month) ? this.view.selected : `${this.view.month}-01`,
                max: settings.disableFuture ? this.today : undefined,
                onChange: day => {
                    this.view.selected = day;
                    this.showMonth(day.slice(0, MONTH.length));
                }
            }
        });

        this.gridEl.empty();
        const weekdays = new Intl.DateTimeFormat(LANG, { weekday: 'short' });
        // 2023-01-01 was a Sunday.
        for (let i = 0; i < 7; i++) {
            this.gridEl.createDiv({
                cls: 'journify-weekday',
                text: weekdays.format(new Date(2023, 0, 1 + ((start + i) % 7)))
            });
        }

        const lead = (month.day() - start + 7) % 7;
        const cells = Math.ceil((lead + month.daysInMonth()) / 7) * 7;
        const date = month.clone().subtract(lead, 'days');
        for (let i = 0; i < cells; i++, date.add(1, 'day')) {
            const day = date.format(DAY);
            const notes = byDay.get(day);
            const tile = this.gridEl.createEl('button', { cls: 'journify-day', attr: { 'data-day': day } });
            tile.toggleClass('is-weekend', weekend.includes(date.day()));
            tile.toggleClass('is-outside', date.month() !== month.month());
            tile.toggleClass('is-today', day === this.today);
            tile.toggleClass('is-selected', day === this.view.selected);
            tile.disabled = settings.disableFuture && day > this.today;
            tile.createSpan({ cls: 'journify-day-number', text: String(date.date()) });
            if (notes) {
                tile.addClass('is-filled');
                tile.createSpan({ cls: 'journify-dots', text: '•'.repeat(notes.length) });
                this.addImage(tile, notes);
            }
        }
    }

    private showMonth(month: string) {
        const current = moment().format(MONTH);
        this.view.month = this.view.plugin.settings.disableFuture && month > current ? current : month;
        this.render();
    }

    // The images of a day, in the order of its notes: banner first, then the embeds.
    private dayImages(notes: TFile[]): ImageSource[] {
        const { app, settings } = this.view.plugin;
        const images = new Set<ImageSource>();
        for (const note of notes) {
            const banner = bannerImage(app, note);
            if (banner && !settings.calDisableBanners) images.add(banner);
            for (const file of embeddedFiles(app, note, IMAGE_EXTENSIONS)) {
                // With banners disabled, an image that serves as the banner is left out as well.
                if (!(settings.calDisableBanners && file === banner)) images.add(file);
            }
            if (!settings.calRotateImages && images.size > 0) return [...images].slice(0, 1);
        }
        return [...images];
    }

    private addImage(tile: HTMLElement, notes: TFile[]) {
        const images = this.dayImages(notes);
        if (images.length === 0) return;
        tile.addClass('has-image');
        const img = tile.createEl('img', { attr: { alt: '' } });
        void this.view.plugin.thumbnails.url(images[0], THUMBNAIL_SIZE).then(url => {
            img.src = url;
        });
        if (images.length > 1) this.rotations.push({ img, images, index: 0 });
    }

    private rotate() {
        if (!this.el.isShown()) return;
        for (const rotation of this.rotations) {
            rotation.index = (rotation.index + 1) % rotation.images.length;
            void this.view.plugin.thumbnails.url(rotation.images[rotation.index], THUMBNAIL_SIZE).then(url => {
                rotation.img.src = url;
            });
        }
    }

    private tileOf(evt: Event) {
        return (evt.target as Element).closest<HTMLButtonElement>('button.journify-day');
    }

    private notesOf(tile: HTMLElement | null): TFile[] {
        return this.view.plugin.index.byDay().get(tile?.dataset.day ?? '') ?? [];
    }

    private onHover(evt: MouseEvent) {
        const tile = this.tileOf(evt);
        const notes = this.notesOf(tile);
        if (tile && notes.length > 0) {
            void this.popup
                .show(tile, notes)
                .catch(error => console.warn('[Journify] Could not load day preview', error));
        } else this.popup.leave();
    }

    // One click: a single note opens in a new tab, several notes open the day menu.
    // The action waits a moment, so a double-click can cancel it and open all notes instead.
    private onClick(evt: MouseEvent) {
        const tile = this.tileOf(evt);
        const day = tile?.dataset.day;
        if (!tile || !day) return;
        this.popup.hide();

        const notes = this.notesOf(tile);
        // Keyboard activation has no pointer position and no double-click to wait for.
        const keyboard = evt.detail === 0;
        const rect = tile.getBoundingClientRect();
        const position = keyboard ? { x: rect.left, y: rect.bottom } : { x: evt.clientX, y: evt.clientY };

        this.view.selected = day;
        if (day.slice(0, 7) !== this.view.month) this.showMonth(day.slice(0, 7));
        else this.gridEl.findAll('.journify-day').forEach(el => el.toggleClass('is-selected', el.dataset.day === day));

        if (notes.length === 0 || evt.detail > 1) return;
        window.clearTimeout(this.clickTimer);
        this.clickTimer = window.setTimeout(
            () => {
                const action =
                    notes.length === 1
                        ? openNotesInNewTabs(this.view.plugin.app, notes)
                        : this.showDayMenu(notes, position, this.el.doc);
                void action.catch(error =>
                    logError(tr('Could not open the note', 'A bejegyzés nem nyitható meg'), error)
                );
            },
            keyboard ? 0 : DOUBLE_CLICK_DELAY_MS
        );
    }

    // Double-click on a day: every note of that day opens in a new tab.
    private onDoubleClick(evt: MouseEvent) {
        window.clearTimeout(this.clickTimer);
        const notes = this.notesOf(this.tileOf(evt));
        if (notes.length > 0) void openNotesInNewTabs(this.view.plugin.app, notes);
    }

    private async showDayMenu(notes: TFile[], position: { x: number; y: number }, doc: Document) {
        const { app } = this.view.plugin;
        const starts = await Promise.all(notes.map(note => noteStart(app, note, 40)));
        const menu = new Menu();
        notes.forEach((note, i) =>
            menu.addItem(item =>
                item
                    .setTitle(starts[i] ? `${note.basename} – ${starts[i]}` : note.basename)
                    .setIcon('file-text')
                    .onClick(() => void openNotesInNewTabs(app, [note]))
            )
        );
        menu.addSeparator();
        menu.addItem(item =>
            item
                .setTitle(tr('Open all', 'Összes megnyitása'))
                .setIcon('files')
                .onClick(() => void openNotesInNewTabs(app, notes))
        );
        menu.showAtPosition(position, doc);
    }
}
