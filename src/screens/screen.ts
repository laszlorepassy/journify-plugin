import { Component, setIcon } from 'obsidian';
import { moment } from '../moment';
import type { JournifyView } from '../view';
import { MONTH } from '../daily-notes';
import { tr, LANG } from '../i18n';

/** One of the views of the Journify pane. Its timers and listeners end when it is removed. */
export abstract class Screen extends Component {
    constructor(
        protected view: JournifyView,
        protected el: HTMLElement
    ) {
        super();
    }

    abstract render(): void;

    onunload() {
        // The pager lives in the view header, so it is cleared here rather than removed with this.el.
        this.view.pagerEl.empty();
        this.el.remove();
    }
}

interface PagerOptions {
    month: string;
    hasPrevious: boolean;
    hasNext: boolean;
    onStep: (months: number) => void;
    onToday: () => void;
}

export function renderPager(parent: HTMLElement, { month, hasPrevious, hasNext, onStep, onToday }: PagerOptions) {
    parent.empty();
    const previous = parent.createDiv({ cls: 'journify-pager-side' });
    const title = parent.createDiv({ cls: 'journify-pager-title' });
    const next = parent.createDiv({ cls: 'journify-pager-side' });

    const button = (side: HTMLElement, label: string, months: number, enabled: boolean) => {
        const el = side.createEl('button', { cls: 'journify-pager-button', attr: { 'aria-label': label } });
        el.disabled = !enabled;
        el.onclick = () => onStep(months);
        return el;
    };
    const previousMonth = tr('Previous month', 'Előző hónap');
    const nextMonth = tr('Next month', 'Következő hónap');

    button(previous, tr('Previous year', 'Előző év'), -12, hasPrevious).setText('«');
    const back = button(previous, previousMonth, -1, hasPrevious);
    back.appendText('‹');
    back.createSpan({ cls: 'journify-pager-label', text: previousMonth });

    title.createEl('h2', {
        text: new Intl.DateTimeFormat(LANG, { year: 'numeric', month: 'long' }).format(moment(month, MONTH).toDate())
    });
    addIconButton(title, 'clock', tr('Jump to today', 'Ugrás a mai napra'), onToday);

    const forward = button(next, nextMonth, 1, hasNext);
    forward.createSpan({ cls: 'journify-pager-label', text: nextMonth });
    forward.appendText('›');
    button(next, tr('Next year', 'Következő év'), 12, hasNext).setText('»');
}

export function addIconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void) {
    const button = parent.createEl('button', {
        cls: 'clickable-icon journify-toolbar-button',
        attr: { 'aria-label': label }
    });
    setIcon(button, icon);
    button.onclick = onClick;
    return button;
}

/** A screen that pages through the months which have content, newest first. */
export abstract class MonthListScreen extends Screen {
    protected bodyEl = this.el.createDiv();

    /** The month of today may be on screen already, so the jump also has to move within it. */
    protected scrollToToday() {
        this.view.contentEl.scrollTop = 0;
    }

    /** Draws the pager and returns the month to show, or null when there is none. */
    protected pageMonths(months: string[]): string | null {
        this.view.pagerEl.empty();
        if (months.length === 0) return null;

        // The closest month with content at or before the given one.
        const atOrBefore = (target: string) => {
            const index = months.findIndex(month => month <= target);
            return index === -1 ? months.length - 1 : index;
        };
        const index = atOrBefore(this.view.month);
        const shown = months[index];
        const show = (month: string) => {
            this.view.month = month;
            // Paging while scrolled down starts at the top of the new month.
            this.view.contentEl.scrollTop = 0;
            this.render();
        };

        renderPager(this.view.pagerEl, {
            month: shown,
            hasPrevious: index < months.length - 1,
            hasNext: index > 0,
            onStep: by => {
                if (Math.abs(by) === 1) {
                    show(months[Math.min(Math.max(index - by, 0), months.length - 1)]);
                    return;
                }
                const target = moment(shown, MONTH).add(by, 'months').format(MONTH);
                if (by < 0) show(months[atOrBefore(target)]);
                else show(months[Math.max(months.filter(month => month >= target).length - 1, 0)]);
            },
            onToday: () => {
                show(moment().format(MONTH));
                this.scrollToToday();
            }
        });
        return shown;
    }
}
