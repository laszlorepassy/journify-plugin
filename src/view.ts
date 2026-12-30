import { ItemView, WorkspaceLeaf } from 'obsidian';
import { moment } from './moment';
import type Journify from './main';
import { Screen, addIconButton } from './screens/screen';
import { CalendarScreen } from './screens/calendar';
import { MediaScreen } from './screens/media';
import { ReaderScreen } from './screens/reader';
import { ICON_ID } from './icon';
import { DAY, MONTH } from './daily-notes';
import { openDefaultTodayNote, openTodayNotes, runToday } from './note-actions';
import { tr } from './i18n';

export const VIEW_TYPE = 'calendarView';

const SCREENS = {
    calendar: { screen: CalendarScreen, icon: 'calendar', label: tr('Calendar', 'Kalendárium') },
    media: { screen: MediaScreen, icon: 'image', label: tr('Media', 'Média') },
    reader: { screen: ReaderScreen, icon: 'book-open', label: tr('Reader', 'Olvasó') }
};
type ScreenName = keyof typeof SCREENS;

export class JournifyView extends ItemView {
    /** Shared by the screens, so switching keeps the month. */
    month: string;
    selected: string;
    /** Sticks to the top of the view: the view switcher and the note buttons, and the month pager below them. */
    headerEl!: HTMLElement;
    /** Filled by the screens that page through months. */
    pagerEl!: HTMLElement;
    private screenName: ScreenName = 'calendar';
    private screen: Screen | null = null;
    private switches = new Map<ScreenName, HTMLElement>();
    private topButton: HTMLElement | null = null;

    constructor(
        leaf: WorkspaceLeaf,
        public plugin: Journify
    ) {
        super(leaf);
        this.selected = moment().format(DAY);
        this.month = moment().format(MONTH);
    }

    getViewType() {
        return VIEW_TYPE;
    }

    getDisplayText() {
        return 'Journify';
    }

    getIcon() {
        return ICON_ID;
    }

    async onOpen() {
        this.contentEl.empty();
        this.contentEl.addClass('journify-view');

        // Outside the scrolled content, so it stays in the bottom right corner.
        this.containerEl.addClass('journify-container');
        const topButton = addIconButton(this.containerEl, 'arrow-up', tr('Back to top', 'Vissza a tetejére'), () =>
            this.contentEl.scrollTo({ top: 0, behavior: 'smooth' })
        );
        topButton.addClass('journify-top');
        this.topButton = topButton;
        this.registerDomEvent(this.contentEl, 'scroll', () =>
            topButton.toggleClass('is-visible', this.contentEl.scrollTop > 200)
        );

        const header = this.contentEl.createDiv({ cls: 'journify-header' });
        this.headerEl = header;
        const toolbar = header.createDiv({ cls: 'journify-toolbar', attr: { role: 'toolbar' } });
        const switcher = toolbar.createDiv({ cls: 'journify-view-switch' });
        for (const name of Object.keys(SCREENS) as ScreenName[]) {
            const { icon, label } = SCREENS[name];
            this.switches.set(
                name,
                addIconButton(switcher, icon, label, () => this.showScreen(name))
            );
        }
        const actions = toolbar.createDiv({ cls: 'journify-actions' });
        addIconButton(actions, 'square-pen', tr("All of today's notes", 'Minden mai bejegyzés'), () =>
            runToday(openTodayNotes, this.plugin)
        );
        addIconButton(actions, 'file-plus', tr("Today's note", 'Mai bejegyzés'), () =>
            runToday(openDefaultTodayNote, this.plugin)
        );
        this.pagerEl = header.createDiv({ cls: 'journify-pager' });

        this.showScreen(this.screenName);
    }

    async onClose() {
        if (this.screen) this.removeChild(this.screen);
        this.screen = null;
        this.switches.clear();
        this.topButton?.remove();
    }

    private showScreen(name: ScreenName) {
        if (this.screen) this.removeChild(this.screen);
        this.screenName = name;
        for (const [key, button] of this.switches) {
            button.toggleClass('is-active', key === name);
            button.setAttr('aria-pressed', String(key === name));
        }
        this.contentEl.scrollTop = 0;
        const el = this.contentEl.createDiv({ cls: 'journify-screen' });
        this.screen = this.addChild(new SCREENS[name].screen(this, el));
    }

    refresh() {
        this.screen?.render();
    }

    /** Recreates the current screen, for settings that are read once. */
    reload() {
        if (this.screen) this.showScreen(this.screenName);
    }

    /** Follows the opened daily note in the calendar; the other screens stay where they are. */
    showDay(day: string) {
        if (this.screenName !== 'calendar' || day === this.selected) return;
        this.selected = day;
        this.month = day.slice(0, 7);
        this.refresh();
    }
}
