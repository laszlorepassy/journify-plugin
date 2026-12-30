import { Component, setIcon } from 'obsidian';
import { moment } from '../moment';
import type { JournifyView } from '../view';
import { DAY, MONTH } from '../daily-notes';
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
    jump: PagerJump;
}

/** The month title, which opens a date picker to move the view to a day. */
export interface PagerJump {
    /** The day the picker starts on, 'YYYY-MM-DD'. */
    value: string;
    /** The latest day that can be picked, if there is one. */
    max?: string;
    onChange: (day: string) => void;
}

export function renderPager(
    parent: HTMLElement,
    { month, hasPrevious, hasNext, onStep, onToday, jump }: PagerOptions
) {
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

    const back = button(previous, previousMonth, -1, hasPrevious);
    back.appendText('‹');
    back.createSpan({ cls: 'journify-pager-label', text: previousMonth });

    const heading = title.createEl('h2');
    const monthName = new Intl.DateTimeFormat(LANG, { year: 'numeric', month: 'long' }).format(
        moment(month, MONTH).toDate()
    );
    addDateButton(heading, monthName, jump);
    addIconButton(title, 'clock', tr('Jump to today', 'Ugrás a mai napra'), onToday);

    const forward = button(next, nextMonth, 1, hasNext);
    forward.createSpan({ cls: 'journify-pager-label', text: nextMonth });
    forward.appendText('›');
}

/** Chromium and Electron have showPicker, which the TypeScript DOM typings used here do not declare. */
type PickerInput = HTMLInputElement & { showPicker(): void };

/**
 * The month name as a button, with a transparent date input over it, so a tap or click opens the native date picker.
 * The text stays in the heading, so the heading still names the month.
 */
function addDateButton(parent: HTMLElement, monthName: string, { value, max, onChange }: PagerJump) {
    const label = tr('Jump to date', 'Ugrás dátumra');
    const wrapper = parent.createSpan({ cls: 'journify-jump' });
    wrapper.createSpan({ cls: 'journify-jump-text', text: `${monthName} ▾` });

    // The input alone takes focus and carries the label; it is over the text, so it gets the click too.
    const input = wrapper.createEl('input', {
        cls: 'journify-jump-input',
        attr: { type: 'date', 'aria-label': label, title: label }
    });
    const openPicker = () => {
        try {
            (input as PickerInput).showPicker();
        } catch {
            // Not every browser allows it; the native click on the input still opens the picker there.
        }
    };
    input.onclick = openPicker;
    if (max) input.max = max;
    input.value = max && value > max ? max : value;
    input.onchange = () => {
        const day = input.value;
        // Partial dates are reported while typing, and years before 1900 are not meant.
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < '1900-01-01') return;
        const picked = max && day > max ? max : day;
        input.value = picked;
        onChange(picked);
    };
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

    /**
     * Scrolls to the entry of a day in the shown month. The month of today may be on screen already, so the jump
     * also has to move within it. With fallbackToEarliest, the earliest entry is taken when none is on or before the day.
     */
    protected abstract scrollToDay(day: string, fallbackToEarliest: boolean): void;

    /** The element a day jump lands on: the latest one not after the day in the current order, else the earliest if asked. */
    protected dayTarget<T extends HTMLElement>(elements: T[], day: string, fallbackToEarliest: boolean): T | undefined {
        const newestFirst = this.view.plugin.settings.newestFirst;
        // In newest-first order the latest element not after the day is the first of the matches.
        const matches = elements.filter(el => (el.dataset.day ?? '') <= day);
        if (matches.length > 0) return newestFirst ? matches[0] : matches[matches.length - 1];
        if (!fallbackToEarliest) return undefined;
        return newestFirst ? elements[elements.length - 1] : elements[0];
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
            onStep: by => show(months[Math.min(Math.max(index - by, 0), months.length - 1)]),
            onToday: () => {
                const today = moment().format(DAY);
                show(moment().format(MONTH));
                this.scrollToDay(today, false);
            },
            jump: {
                value: `${shown}-01`,
                onChange: day => {
                    // The month of the day, or the closest one with content before it.
                    show(day.slice(0, MONTH.length));
                    this.scrollToDay(day, true);
                }
            }
        });
        return shown;
    }
}
