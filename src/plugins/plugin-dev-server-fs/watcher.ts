import chokidar, { type FSWatcher } from 'chokidar';
import path from 'path';

/** changes within this time are reported together, e.g. editors write a file in several steps */
const DEBOUNCE_MS = 100;

/** never watched, wherever they are: watching them would be slow and they are no content */
const IGNORED_DIRECTORIES = new Set(['.git', 'node_modules']);
/** the generated files of docusaurus */
const IGNORED_TOP_LEVEL_DIRECTORIES = new Set(['.docusaurus', 'build']);

export interface WatchListener {
    /** called once the watcher reports changes, changes made before may be missed */
    onReady: () => void;
    /** the changed files and directories, relative to the site directory, e.g. `docs/intro.md` */
    onChange: (paths: string[]) => void;
}

/**
 * Reports the changes of the files in the site directory, e.g. made by another editor.
 * The directory is only watched while someone listens.
 */
export class SiteWatcher {
    private readonly root: string;
    private readonly listeners = new Set<WatchListener>();
    private watcher: FSWatcher | null = null;
    private isReady = false;
    private pendingPaths = new Set<string>();
    private flushTimer: NodeJS.Timeout | null = null;

    constructor(siteDir: string) {
        this.root = path.resolve(siteDir);
    }

    get isWatching() {
        return this.watcher !== null;
    }

    /** @returns the function to stop listening */
    subscribe(listener: WatchListener) {
        this.listeners.add(listener);
        if (!this.watcher) {
            this.watcher = this.startWatching();
        } else if (this.isReady) {
            // like the first listener, notified after `subscribe` returned
            setImmediate(() => {
                if (this.listeners.has(listener)) {
                    listener.onReady();
                }
            });
        }
        return () => this.unsubscribe(listener);
    }

    private unsubscribe(listener: WatchListener) {
        this.listeners.delete(listener);
        if (this.listeners.size > 0) {
            return;
        }
        this.watcher?.close();
        this.watcher = null;
        this.isReady = false;
        this.pendingPaths.clear();
        if (this.flushTimer) {
            clearTimeout(this.flushTimer);
            this.flushTimer = null;
        }
    }

    private startWatching() {
        const watcher = chokidar.watch(this.root, {
            ignoreInitial: true,
            ignored: (watchedPath: string) => this.isIgnored(watchedPath)
        });
        watcher.on('ready', () => {
            this.isReady = true;
            this.listeners.forEach((listener) => listener.onReady());
        });
        watcher.on('all', (_event, changedPath) => this.handleChange(changedPath));
        watcher.on('error', (err) => console.warn('[dev-server-fs] watching the site failed', err));
        return watcher;
    }

    private handleChange(changedPath: string) {
        this.pendingPaths.add(this.sitePathOf(changedPath));
        this.flushTimer ??= setTimeout(() => this.flush(), DEBOUNCE_MS);
    }

    private flush() {
        const paths = [...this.pendingPaths];
        this.pendingPaths.clear();
        this.flushTimer = null;
        this.listeners.forEach((listener) => listener.onChange(paths));
    }

    private isIgnored(watchedPath: string) {
        const segments = this.sitePathOf(watchedPath).split('/');
        if (IGNORED_TOP_LEVEL_DIRECTORIES.has(segments[0])) {
            return true;
        }
        return segments.some((segment) => IGNORED_DIRECTORIES.has(segment));
    }

    private sitePathOf(absolutePath: string) {
        return path.relative(this.root, absolutePath).split(path.sep).join(path.posix.sep);
    }
}
