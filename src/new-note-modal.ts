import { Modal, Setting, TFile, TFolder, Vault, normalizePath } from 'obsidian';
import { moment } from './moment';
import type Journify from './main';
import { DAY, getNoteConfig } from './daily-notes';
import { createNoteFor, findTemplate } from './note-actions';
import { tr } from './i18n';
import { logError } from './log';

export class NewNoteModal extends Modal {
    constructor(private plugin: Journify) {
        super(plugin.app);
    }

    onOpen() {
        const config = getNoteConfig(this.app, this.plugin.settings);
        const defaultTemplate = findTemplate(this.app, config.template);
        const templates = new Map<string, TFile>();
        if (defaultTemplate) templates.set(defaultTemplate.path, defaultTemplate);
        const folder = config.templateFolder
            ? this.app.vault.getFolderByPath(normalizePath(config.templateFolder))
            : null;
        if (folder instanceof TFolder) {
            Vault.recurseChildren(folder, child => {
                if (child instanceof TFile && child.extension === 'md') templates.set(child.path, child);
            });
        }

        let date = moment().format(DAY);
        let time = moment().format('HH:mm');
        let templatePath = defaultTemplate?.path ?? '';

        this.setTitle(tr('New daily note', 'Új napi bejegyzés'));
        new Setting(this.contentEl).setName(tr('Date', 'Dátum')).addText(text => {
            text.inputEl.type = 'date';
            text.setValue(date).onChange(value => {
                date = value;
            });
        });
        new Setting(this.contentEl).setName(tr('Time', 'Időpont')).addText(text => {
            text.inputEl.type = 'time';
            text.setValue(time).onChange(value => {
                time = value;
            });
        });
        new Setting(this.contentEl).setName(tr('Template', 'Sablon')).addDropdown(dropdown => {
            dropdown.addOption('', tr('None', 'Nincs'));
            for (const template of templates.values()) dropdown.addOption(template.path, template.basename);
            dropdown.setValue(templatePath).onChange(value => {
                templatePath = value;
            });
        });
        new Setting(this.contentEl).addButton(button =>
            button
                .setButtonText(tr('Create note', 'Létrehozás'))
                .setCta()
                .onClick(async () => {
                    const noteDate = moment(`${date} ${time || '00:00'}`, `${DAY} HH:mm`, true);
                    if (!noteDate.isValid()) {
                        logError(tr('Choose a valid date.', 'Adj meg egy érvényes dátumot.'));
                        return;
                    }
                    button.setDisabled(true);
                    try {
                        await createNoteFor(this.plugin, noteDate, templates.get(templatePath) ?? null);
                        this.close();
                    } catch (error) {
                        logError(tr('Could not create the daily note', 'A bejegyzés nem hozható létre'), error);
                        button.setDisabled(false);
                    }
                })
        );
    }

    onClose() {
        this.contentEl.empty();
    }
}
