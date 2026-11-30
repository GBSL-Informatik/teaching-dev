import {
    deleteFile,
    DevServerFsError,
    listDirectory,
    moveEntry,
    readFileWithSha,
    watchFiles,
    writeFile,
    type DevServerFsEntry
} from '@tdev-api/devServerFs';
import { action } from 'mobx';
import BinFile from './BinFile';
import CmsBackend, {
    type BackendCapabilities,
    type DirectoryEntry,
    type FileChange,
    type FileEntry,
    type ReadResult
} from './CmsBackend';
import { LOCAL_BRANCH, LOCAL_REPOSITORY } from './cmsLocation';
import { default as FileModel } from './File';
import FileStub from './FileStub';
import type { FileStubProps } from './iFile';

/** the branch is read from the `ref` of the url, see `iEntry.branch` */
const entryUrl = (path: string) => {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    return `local:///${encodedPath}?ref=${LOCAL_BRANCH}`;
};

const sitePath = (path: string) => `/${path}`;

/** `''` for the root directory, e.g. `docs` for `docs/intro.md` */
const parentPathOf = (path: string) => path.split('/').slice(0, -1).join('/');

const fileProps = (path: string, sha: string, size: number): FileStubProps => ({
    name: path.split('/').pop() ?? path,
    path,
    sha,
    size,
    url: entryUrl(path),
    html_url: null,
    git_url: null,
    download_url: null
});

const directoryEntry = ({ path, sha, size, type }: DevServerFsEntry): DirectoryEntry => ({
    ...fileProps(path, sha, size),
    type
});

/**
 * The files of the site directory, read and written through the dev server (`yarn start` only).
 * There is no git: changes are written to the working directory, with the fixed branch `LOCAL_BRANCH`.
 * Several changes are not written at once, which is fine for a single person editing on their computer.
 * Changes made by other editors are loaded while watching, see `startWatching`.
 */
class LocalBackend extends CmsBackend {
    readonly capabilities: BackendCapabilities = {
        hasGit: false,
        savesWithShortcut: true,
        versionLocation: 'im Projektordner'
    };
    private watchController: AbortController | null = null;

    get canWrite() {
        return true;
    }

    get repoKey() {
        return LOCAL_REPOSITORY;
    }

    /** reloads the loaded directories when their files change, e.g. when edited in another editor */
    startWatching() {
        if (this.watchController) {
            return;
        }
        this.watchController = new AbortController();
        watchFiles(
            {
                onReady: () => this.reloadLoadedDirectories(),
                onChange: (paths) => this.reloadParentDirectories(paths)
            },
            this.watchController.signal
        );
    }

    stopWatching() {
        this.watchController?.abort();
        this.watchController = null;
    }

    protected readDirectory(_branch: string, path: string) {
        return listDirectory(sitePath(path)).then((entries) => entries.map(directoryEntry));
    }

    protected async readEntry(_branch: string, path: string): Promise<ReadResult> {
        try {
            const { content, sha } = await readFileWithSha(sitePath(path));
            const bytes = new Uint8Array(await content.arrayBuffer());
            return { type: 'file', props: fileProps(path, sha, bytes.length), content: bytes };
        } catch (err) {
            // the dev server answers 400 for a directory, but also e.g. for a path outside of the site
            if (!(err instanceof DevServerFsError && err.status === 400)) {
                throw err;
            }
            const entries = await this.readDirectory(LOCAL_BRANCH, path).catch(() => {
                throw err;
            });
            return { type: 'dir', entries };
        }
    }

    /** without a `sha`, the file must not exist yet, as on github */
    protected async writeFile(_branch: string, path: string, content: Uint8Array<ArrayBuffer>, sha?: string) {
        const written = await writeFile(sitePath(path), content, sha ?? null);
        return { props: fileProps(path, written.sha, content.length), created: written.created };
    }

    protected removeFile(file: FileModel | FileStub | BinFile) {
        return deleteFile(sitePath(file.path));
    }

    protected writeMove(entry: FileEntry, newPath: string) {
        return moveEntry(sitePath(entry.path), sitePath(newPath));
    }

    protected async writeChanges(_branch: string, _message: string, changes: FileChange[]) {
        for (const { path, content } of changes) {
            if (content === null) {
                await deleteFile(sitePath(path));
            } else {
                await writeFile(sitePath(path), content);
            }
        }
    }

    protected rootDirProps() {
        return { ...fileProps('', '', 0), name: '/', path: '/' };
    }

    /** e.g. after reconnecting, when changes may have been missed */
    private reloadLoadedDirectories() {
        const loadedDirs = (this.entries.get(LOCAL_BRANCH) ?? []).filter(
            (entry) => entry.type === 'dir' && entry.path !== '/'
        );
        this.reloadDirectories(['', ...loadedDirs.map((dir) => dir.path)]);
    }

    private reloadParentDirectories(paths: string[]) {
        this.reloadDirectories(paths.map(parentPathOf));
    }

    private reloadDirectories(paths: string[]) {
        new Set(paths).forEach((path) => {
            if (this.isLoadedDirectory(path)) {
                this.reloadDirectory(path);
            }
        });
    }

    /**
     * Unlike `fetchDirectory`, removes deleted entries and replaces changed files by stubs.
     * Listings applied out of order heal themselves: each change is reported again.
     */
    private reloadDirectory(path: string) {
        return this.readDirectory(LOCAL_BRANCH, path)
            .then(
                action((entries) => {
                    // pending edits become unsaved changes before the edited file may be replaced
                    this.flushEditedFile();
                    this.removeMissingEntries(path, entries);
                    this._handleDirectoryResponse(entries, LOCAL_BRANCH, false, false);
                })
            )
            .catch((err) => {
                // a deleted directory is removed when its parent directory is reloaded
                if (err instanceof DevServerFsError && err.status === 404) {
                    return;
                }
                console.warn('Reloading the directory failed', path, err);
            });
    }

    @action
    private removeMissingEntries(dirPath: string, entries: DirectoryEntry[]) {
        const existingPaths = new Set(entries.map((entry) => entry.path));
        const parentPath = dirPath === '' ? '/' : dirPath;
        (this.entries.get(LOCAL_BRANCH) ?? [])
            .filter((entry) => entry.parentPath === parentPath && !existingPaths.has(entry.path))
            .filter((entry) => entry.type === 'dir' || !entry.isDummy)
            .forEach((entry) => this._rmEntriesIn(LOCAL_BRANCH, entry.path));
    }

    private flushEditedFile() {
        const edited = this.store.editedFile;
        if (edited?.type === 'file') {
            edited.flushEditor();
        }
    }

    private isLoadedDirectory(path: string) {
        if (path === '') {
            return this.entries.has(LOCAL_BRANCH);
        }
        const dir = this.store.findEntry(LOCAL_BRANCH, path);
        return dir?.type === 'dir' && dir.isFetched;
    }
}

export default LocalBackend;
