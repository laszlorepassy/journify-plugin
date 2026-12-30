import { Plugin, TFile, WorkspaceLeaf, addIcon, debounce, removeIcon } from 'obsidian';
import { JournifyView, VIEW_TYPE } from './view';
import { NewNoteModal } from './new-note-modal';
import { DailyNoteIndex, getNoteConfig } from './daily-notes';
import { JournifySettings, JournifySettingTab, DEFAULT_SETTINGS } from './settings';
import { Thumbnails } from './thumbnails';
import { openDefaultTodayNote, runToday } from './note-actions';
import { ICON_ID, ICON_SVG } from './icon';
import { tr } from './i18n';
import { logError } from './log';

export default class Journify extends Plugin {
    settings: JournifySettings = DEFAULT_SETTINGS;
    index = new DailyNoteIndex(this.app, () => getNoteConfig(this.app, this.settings));
    thumbnails = new Thumbnails(this.app);
    /** Bursts of changes (sync, typing) redraw the views only once. */
    readonly scheduleRefresh = debounce(() => this.views().forEach(view => view.refresh()), 300, true);

    async onload() {
        const saved: unknown = await this.loadData();
        this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
        addIcon(ICON_ID, ICON_SVG);
        this.register(() => removeIcon(ICON_ID));
        this.register(() => this.thumbnails.clear());
        this.registerView(VIEW_TYPE, leaf => new JournifyView(leaf, this));
        this.addSettingTab(new JournifySettingTab(this.app, this));

        this.addRibbonIcon(ICON_ID, tr('Open Journify calendar', 'Journify kalendárium megnyitása'), () =>
            this.openView()
        );
        this.addCommand({
            id: 'open-calendar',
            name: tr('Open calendar', 'Kalendárium megnyitása'),
            icon: ICON_ID,
            callback: () => this.openView()
        });
        this.addCommand({
            id: 'open-today',
            name: tr("Open today's note", 'Mai bejegyzés megnyitása'),
            icon: 'lucide-square-pen',
            callback: () => runToday(openDefaultTodayNote, this)
        });
        this.addCommand({
            id: 'new-note',
            name: tr('New daily note', 'Új napi bejegyzés'),
            icon: 'lucide-file-plus',
            callback: () => new NewNoteModal(this).open()
        });

        this.registerEvent(
            this.app.workspace.on('file-open', file => {
                const day = file && this.index.dayOf(file);
                if (day) this.views().forEach(view => view.showDay(day));
            })
        );

        this.app.workspace.onLayoutReady(() => {
            // Registered only now: during startup "create" fires for every file.
            this.registerEvent(
                this.app.vault.on('create', file => {
                    if (file instanceof TFile && this.index.update(file)) this.scheduleRefresh();
                })
            );
            this.registerEvent(
                this.app.vault.on('rename', file => {
                    if (file instanceof TFile && this.index.update(file)) this.scheduleRefresh();
                })
            );
            this.registerEvent(
                this.app.vault.on('delete', file => {
                    if (file instanceof TFile && this.index.remove(file)) this.scheduleRefresh();
                })
            );
            this.registerEvent(
                this.app.metadataCache.on('changed', file => {
                    if (this.index.dayOf(file)) this.scheduleRefresh();
                })
            );
            // Once more when the initial indexing of the metadata ends.
            const resolved = this.app.metadataCache.on('resolved', () => {
                this.app.metadataCache.offref(resolved);
                this.scheduleRefresh();
            });
            this.registerEvent(resolved);
            this.scheduleRefresh();
            if (this.settings.calStartup) this.openView();
        });
    }

    views(): JournifyView[] {
        return this.app.workspace
            .getLeavesOfType(VIEW_TYPE)
            .map(leaf => leaf.view)
            .filter((view): view is JournifyView => view instanceof JournifyView);
    }

    openView() {
        const { workspace } = this.app;
        const open = async () => {
            let leaf: WorkspaceLeaf | null = workspace.getLeavesOfType(VIEW_TYPE)[0] ?? null;
            if (!leaf) {
                const location = this.settings.calLocation;
                leaf =
                    location === 'right'
                        ? workspace.getRightLeaf(false)
                        : location === 'left'
                          ? workspace.getLeftLeaf(false)
                          : workspace.getLeaf('tab');
                await leaf?.setViewState({ type: VIEW_TYPE, active: true });
            }
            // Also expands a collapsed sidebar.
            if (leaf) await workspace.revealLeaf(leaf);
        };
        void open().catch(error => logError(tr('Could not open Journify', 'A Journify nem nyitható meg'), error));
    }
}
