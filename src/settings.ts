import { App, PluginSettingTab, Setting, SettingDefinitionItem } from 'obsidian';
import type Journify from './main';
import { DAY } from './daily-notes';
import { tr } from './i18n';

export interface JournifySettings {
    newNoteMode: 'reading' | 'source' | 'live';
    overrideFolder: boolean;
    overriddenFolder: string;
    overrideFormat: boolean;
    overriddenFormat: string;
    calendarType: 'iso8601' | 'gregory' | 'hebrew' | 'islamic';
    disableFuture: boolean;
    calLocation: 'tab' | 'right' | 'left';
    calDisableBanners: boolean;
    calRotateImages: boolean;
    calImageRotationInterval: number;
    calStartup: boolean;
    /** Order of the Reader and Media views, shared by both: false is oldest first. */
    newestFirst: boolean;
}

export const DEFAULT_SETTINGS: JournifySettings = {
    newNoteMode: 'live',
    overrideFolder: false,
    overriddenFolder: '',
    overrideFormat: false,
    overriddenFormat: '',
    calendarType: 'iso8601',
    disableFuture: false,
    calLocation: 'tab',
    calDisableBanners: false,
    calRotateImages: false,
    calImageRotationInterval: 1,
    calStartup: false,
    newestFirst: false
};

export class JournifySettingTab extends PluginSettingTab {
    constructor(
        app: App,
        private plugin: Journify
    ) {
        super(app, plugin);
    }

    async setControlValue(key: string, value: unknown) {
        (this.plugin.settings as unknown as Record<string, unknown>)[key] = value;
        await this.plugin.saveData(this.plugin.settings);
        // The index notices folder and format changes by itself.
        this.plugin.views().forEach(view => view.reload());
        this.refreshDomState();
        if (key === 'calendarType') this.update();
    }

    getSettingDefinitions(): SettingDefinitionItem[] {
        const { settings } = this.plugin;
        const startDay = {
            iso8601: tr('Monday', 'hétfő'),
            gregory: tr('Sunday', 'vasárnap'),
            hebrew: tr('Sunday', 'vasárnap'),
            islamic: tr('Saturday', 'szombat')
        }[settings.calendarType];

        const formatDescription = createFragment(fragment => {
            fragment.appendText(tr('The ', 'A napi bejegyzések felismeréséhez és létrehozásához használt '));
            fragment.createEl('a', { text: 'Moment.js', href: 'https://momentjs.com/docs/#/displaying/format/' });
            fragment.appendText(tr(' date format used to recognize and create daily notes.', ' dátumformátum.'));
        });
        const renderFormat = (setting: Setting) => {
            setting.descEl.createEl('br');
            setting.descEl.appendText(tr('Dates will appear as: ', 'A dátumok így jelennek meg: '));
            const sample = setting.descEl.createSpan({ cls: 'journify-sample' });
            setting.addMomentFormat(input =>
                input
                    .setDefaultFormat(DAY)
                    .setSampleEl(sample)
                    .setValue(settings.overriddenFormat)
                    .onChange(value => this.setControlValue('overriddenFormat', value))
            );
        };

        return [
            {
                name: tr('Open new daily notes in', 'Új napi bejegyzés megnyitása'),
                desc: tr(
                    'The mode new daily notes created by Journify will open in.',
                    'A Journify által létrehozott napi bejegyzések ebben a módban nyílnak meg.'
                ),
                control: {
                    type: 'dropdown',
                    key: 'newNoteMode',
                    options: {
                        reading: tr('Reading', 'Olvasó nézet'),
                        source: tr('Source mode', 'Forrás mód'),
                        live: tr('Live preview', 'Élő előnézet')
                    }
                }
            },
            {
                type: 'group',
                heading: tr('Daily notes overrides', 'Napi bejegyzések felülbírálása'),
                items: [
                    {
                        name: tr('Override daily notes folder', 'Napi bejegyzések mappájának felülbírálása'),
                        desc: tr(
                            'Override the folder path supplied by the Daily notes plugin.',
                            'A Napi jegyzetek bővítményben megadott mappa felülbírálása.'
                        ),
                        control: { type: 'toggle', key: 'overrideFolder' }
                    },
                    {
                        name: tr('Daily notes folder', 'Napi bejegyzések mappája'),
                        desc: tr("Leave blank to use the vault's root folder.", 'Üresen hagyva a tár gyökérmappája.'),
                        visible: () => settings.overrideFolder,
                        control: { type: 'folder', key: 'overriddenFolder', placeholder: 'Journal', includeRoot: true }
                    },
                    {
                        name: tr(
                            'Override daily notes date format',
                            'Napi bejegyzések dátumformátumának felülbírálása'
                        ),
                        desc: tr(
                            'Override the date format supplied by the Daily notes plugin.',
                            'A Napi jegyzetek bővítményben megadott dátumformátum felülbírálása.'
                        ),
                        control: { type: 'toggle', key: 'overrideFormat' }
                    },
                    {
                        name: tr('Daily notes date format', 'Napi bejegyzések dátumformátuma'),
                        desc: formatDescription,
                        visible: () => settings.overrideFormat,
                        render: renderFormat
                    }
                ]
            },
            {
                type: 'group',
                heading: tr('Calendar', 'Kalendárium'),
                items: [
                    {
                        name: tr('Calendar type', 'Naptártípus'),
                        desc: tr(
                            `Controls the starting weekday. The selected calendar starts on ${startDay}.`,
                            `A hét kezdőnapját határozza meg. A kiválasztott naptárban: ${startDay}.`
                        ),
                        control: {
                            type: 'dropdown',
                            key: 'calendarType',
                            options: {
                                gregory: tr('Gregorian', 'Gergely-naptár'),
                                hebrew: tr('Hebrew', 'Héber'),
                                islamic: tr('Islamic', 'Iszlám'),
                                iso8601: 'ISO 8601'
                            }
                        }
                    },
                    {
                        name: tr('Disable future dates', 'Jövőbeli dátumok tiltása'),
                        desc: tr(
                            'Disable access to future dates in the calendar.',
                            'A jövőbeli napok nem választhatók ki a kalendáriumban.'
                        ),
                        control: { type: 'toggle', key: 'disableFuture' }
                    },
                    {
                        name: tr('Disable banner images', 'Banner képek kikapcsolása'),
                        desc: tr(
                            'Do not show banner images in the calendar and the reader.',
                            'A banner képek ne jelenjenek meg a kalendáriumban és az olvasóban.'
                        ),
                        control: { type: 'toggle', key: 'calDisableBanners' }
                    },
                    {
                        name: tr('Rotate images', 'Képek váltakozása'),
                        desc: tr(
                            'Rotate through all images found on a day in calendar tiles.',
                            'A nap összes képe felváltva jelenjen meg a kalendáriumban.'
                        ),
                        control: { type: 'toggle', key: 'calRotateImages' }
                    },
                    {
                        name: tr('Image rotation interval', 'Képváltás időköze'),
                        desc: tr(
                            'The number of seconds each calendar image remains visible.',
                            'Ennyi másodpercig látszik egy-egy kép a kalendáriumban.'
                        ),
                        visible: () => settings.calRotateImages,
                        control: {
                            type: 'slider',
                            key: 'calImageRotationInterval',
                            min: 0.25,
                            max: 5,
                            step: 0.25,
                            displayFormat: value => `${value} s`
                        }
                    },
                    {
                        name: tr('Opening location', 'Megnyitás helye'),
                        desc: tr('Where the calendar opens.', 'A kalendárium itt nyílik meg.'),
                        control: {
                            type: 'dropdown',
                            key: 'calLocation',
                            options: {
                                tab: tr('Tab', 'Lap'),
                                right: tr('Right sidebar', 'Jobb oldalsáv'),
                                left: tr('Left sidebar', 'Bal oldalsáv')
                            }
                        }
                    },
                    {
                        name: tr('Open on startup', 'Megnyitás indításkor'),
                        desc: tr(
                            'Open the calendar when the vault starts.',
                            'A kalendárium megnyitása a tár indulásakor.'
                        ),
                        control: { type: 'toggle', key: 'calStartup' }
                    }
                ]
            }
        ];
    }
}
