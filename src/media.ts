import { App, TFile } from 'obsidian';

export const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'heic', 'avif']);
export const MEDIA_EXTENSIONS = new Set([
    ...IMAGE_EXTENSIONS,
    'mp3',
    'm4a',
    'wav',
    'ogg',
    'flac',
    'aac',
    'mp4',
    'mov',
    'webm',
    'mkv',
    'avi',
    '3gp',
    '3gpp'
]);

/** An image of the vault, or the URL of a remote one. */
export type ImageSource = TFile | string;

/** The embedded files of a note that have one of the given extensions. Uses the metadata cache only. */
export function embeddedFiles(app: App, note: TFile, extensions: Set<string>): TFile[] {
    const files: TFile[] = [];
    for (const embed of app.metadataCache.getFileCache(note)?.embeds ?? []) {
        const file = app.metadataCache.getFirstLinkpathDest(embed.link, note.path);
        if (file && extensions.has(file.extension.toLowerCase())) files.push(file);
    }
    return files;
}

interface CommunityApp {
    plugins?: { getPlugin(id: string): { settings?: { frontmatterField?: string } } | null };
}

/** The frontmatter property of banner images, as set in the Banners plugin. */
function bannerProperty(app: App): string {
    return (
        (app as unknown as CommunityApp).plugins?.getPlugin('obsidian-banners')?.settings?.frontmatterField || 'banner'
    );
}

export function bannerImage(app: App, note: TFile): ImageSource | null {
    const value: unknown = app.metadataCache.getFileCache(note)?.frontmatter?.[bannerProperty(app)];
    if (typeof value !== 'string') return null;
    if (/^https?:\/\//i.test(value)) return value;
    const link = /\[\[([^\]|#]+)/.exec(value)?.[1] ?? value;
    const file = app.metadataCache.getFirstLinkpathDest(link.trim(), note.path);
    return file && IMAGE_EXTENSIONS.has(file.extension.toLowerCase()) ? file : null;
}
