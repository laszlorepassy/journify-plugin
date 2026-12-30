# Journify

Calendar, media and reader views for your daily notes in [Obsidian](https://obsidian.md).

![Calendar view](docs/calendar.png)

## Views

The buttons on the left of the toolbar switch between the three views. All of them page by month: `‹ ›` steps one month. Clicking the month name opens a date picker to jump to any day, and the clock beside it jumps back to today.

The **sort** button at the right of the toolbar sets oldest or newest first in the Reader and Media views; it is off in the Calendar. The choice is shared by Reader and Media and remembered.

When a view is scrolled down, a **Back to top** button appears in its bottom right corner.

### Calendar

Days with notes are highlighted, with one dot per note and a thumbnail of the images in them.

| Action             | Result                                                                  |
| ------------------ | ----------------------------------------------------------------------- |
| Hover over a day   | Preview of the beginning of its notes (desktop only)                    |
| Click a day        | Opens its note in a new tab; with several notes, a menu lets you choose |
| Double-click a day | Opens all notes of the day                                              |
| Open a daily note  | The calendar follows it to its day                                      |

### Media

The images, audio and video embedded in the daily notes of a month. Click a tile to open the note that contains it; Ctrl/Cmd-click or middle-click opens it in a new tab.

![Media view](docs/media.png)

### Reader

Every daily note of a month in full, oldest first, with images and other embeds. Click a title to open the note. Text, headings and entry titles use the same sizes as in the editor. The clock button scrolls to today's entry, or to the latest earlier one if there is none today.

![Reader view](docs/reader.png)

## Creating notes

- **Today's note** (right-most toolbar button, or the _Open today's note_ command): opens `<folder>/<today>.md`, creating it from your Daily notes template if it does not exist.
- **All of today's notes** (toolbar button): opens every note of today, each in its own tab.
- **New daily note** command: choose the date, time and template. The placeholders `{{date}}`, `{{time}}` and `{{title}}` are filled in, also with a format such as `{{date:dddd}}`.

## Which files are daily notes?

A Markdown file in your daily notes folder whose name is a date in the configured format, optionally followed by a space and a title:

```
2026-12-30.md
2026-12-30 Trip to the lake.md
```

The folder, date format and template are taken from the core **Daily notes** plugin. The folder and the format can be overridden in the Journify settings.

## Settings

| Setting                    | Description                                                  |
| -------------------------- | ------------------------------------------------------------ |
| Open new daily notes in    | Reading view, source mode or live preview                    |
| Folder and format override | Use a different folder or date format than the core plugin   |
| Calendar type              | First day of the week and weekend days                       |
| Disable future dates       | Days after today cannot be selected                          |
| Disable banner images      | Do not show banner images                                    |
| Rotate images              | Cycle through all images of a day, at an adjustable interval |
| Opening location           | Tab, left sidebar or right sidebar                           |
| Open on startup            | Open Journify when the vault starts                          |

A banner is the image named in the `banner` property of a note (or in the property set in the Banners plugin).

The interface is in English, or in Hungarian when Obsidian is set to Hungarian.

## Privacy and network use

Journify collects no data and contacts no service of its own. It loads a remote address only if your notes point to one: a `banner` property with a web URL, or a web image or embed shown in the reader view.

## Installation

Requires Obsidian 1.13.0 or later.

**From Obsidian:** Settings → Community plugins → Browse → search for _Journify_.

**Manually:** download `main.js`, `manifest.json` and `styles.css` from the latest release into `<vault>/.obsidian/plugins/journify/`, then enable Journify under Community plugins.

## Development

```bash
npm install
npm run dev     # rebuild on change
npm run build   # type check and minified build
npm run format  # Prettier
```

## License

[GPL-3.0-or-later](LICENSE) © 2026 Laszlo Repassy
