import { App, TFile } from 'obsidian';
import type { ImageSource } from './media';

const CACHE_LIMIT = 600;
const PARALLEL_LIMIT = 4;

/** Downscaled copies of vault images, so that grids do not hold full-size photos in memory. */
export class Thumbnails {
    private cache = new Map<string, Promise<string>>();
    private queue: (() => void)[] = [];
    private running = 0;

    constructor(private app: App) {}

    url(source: ImageSource, size: number): Promise<string> {
        if (typeof source === 'string') return Promise.resolve(source);
        // Animations and vector images are shown as they are.
        if (source.extension === 'gif' || source.extension === 'svg')
            return Promise.resolve(this.app.vault.getResourcePath(source));

        const key = `${size}:${source.stat.mtime}:${source.path}`;
        let url = this.cache.get(key);
        if (url) this.cache.delete(key);
        else url = this.enqueue(() => this.resize(source, size));
        // Re-inserting keeps the least recently used entry first.
        this.cache.set(key, url);
        this.trim();
        return url;
    }

    clear() {
        for (const url of this.cache.values()) void url.then(revoke);
        this.cache.clear();
    }

    private trim() {
        for (const [key, url] of this.cache) {
            if (this.cache.size <= CACHE_LIMIT) return;
            this.cache.delete(key);
            void url.then(revoke);
        }
    }

    private enqueue(task: () => Promise<string>): Promise<string> {
        return new Promise(resolve => {
            const run = () => {
                this.running++;
                void task().then(url => {
                    resolve(url);
                    this.running--;
                    this.queue.shift()?.();
                });
            };
            if (this.running < PARALLEL_LIMIT) run();
            else this.queue.push(run);
        });
    }

    // Never rejects: an image that cannot be resized is shown in its original form.
    private async resize(file: TFile, size: number): Promise<string> {
        const original = this.app.vault.getResourcePath(file);
        try {
            const bitmap = await createImageBitmap(new Blob([await this.app.vault.readBinary(file)]));
            const scale = size / Math.max(bitmap.width, bitmap.height);
            if (scale >= 1) {
                bitmap.close();
                return original;
            }
            const canvas = createEl('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close();
            const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.82));
            return blob ? URL.createObjectURL(blob) : original;
        } catch {
            return original;
        }
    }
}

function revoke(url: string) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}

/** Calls `load` once for every element that comes near the visible part of `root`. */
export function lazyObserver(root: HTMLElement, load: (element: Element) => void): IntersectionObserver {
    const view = root.win as Window & typeof globalThis;
    const observer = new view.IntersectionObserver(
        entries => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                observer.unobserve(entry.target);
                load(entry.target);
            }
        },
        { root, rootMargin: '300px' }
    );
    return observer;
}
