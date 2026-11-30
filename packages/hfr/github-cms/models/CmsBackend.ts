import { trimSlashes } from '@tdev-models/helpers/trimSlashes';
import { ApiState } from '@tdev-stores/iStore';
import { action, IObservableArray, observable } from 'mobx';
import { CmsStore } from '../stores/CmsStore';
import BinFile from './BinFile';
import Dir from './Dir';
import { default as FileModel } from './File';
import FileStub from './FileStub';
import { isBinaryFile, isSameOrInside, movedPath } from './helpers';
import type { iEntryProps } from './iEntry';
import { FileStubProps, iFile } from './iFile';

/** writes the content to the file at `path`, or deletes the file when the content is `null` */
export interface FileChange {
    path: string;
    content: string | Uint8Array<ArrayBuffer> | null;
}

/** an entry of a directory, with the props of github's contents api */
export interface DirectoryEntry extends FileStubProps {
    /** e.g. `file` or `dir`, other types such as symlinks are not shown */
    type: string;
}

/** the content of a path: a file or, when the path is a directory, its entries */
export type ReadResult =
    | { type: 'dir'; entries: DirectoryEntry[] }
    | { type: 'file'; props: FileStubProps; content: Uint8Array<ArrayBuffer> };

export interface WrittenFile {
    props: FileStubProps;
    created: boolean;
}

export type FileEntry = FileStub | BinFile | FileModel | Dir;

/**
 * What the ui offers for a backend. Ask for a capability, not for the backend:
 * a new git feature is then hidden for the local backend without further checks.
 */
export interface BackendCapabilities {
    /** branches, pull requests and the github account */
    hasGit: boolean;
    /** Ctrl+S saves the file. On github, a save is a commit: it is only started with the button */
    savesWithShortcut: boolean;
    /** where the saved version of a file is, e.g. `auf GitHub` */
    versionLocation: string;
}

/**
 * Where the cms reads and writes files, e.g. a github repository or, in dev mode, the site directory.
 * Keeps the loaded entries of each branch as a tree, see `CmsStore.findEntry`.
 *
 * Only file operations belong here: git features such as branches and pull requests are
 * provided by `Github` and are not available for the other backends.
 */
abstract class CmsBackend {
    readonly store: CmsStore;

    /** the loaded entries of each branch, including its root directory */
    entries = observable.map<string, IObservableArray<FileEntry>>([], {
        deep: false
    });

    constructor(store: CmsStore) {
        this.store = store;
    }

    abstract readonly capabilities: BackendCapabilities;
    abstract get canWrite(): boolean;
    /** the repository of the backend: loaded results are dropped when it changed in the meantime */
    abstract get repoKey(): string;

    /** the entries of the directory at `path`, `''` for the root directory */
    protected abstract readDirectory(branch: string, path: string): Promise<DirectoryEntry[]>;
    protected abstract readEntry(branch: string, path: string): Promise<ReadResult>;
    /**
     * Writes the file only when it has the given `sha`, or does not exist without a `sha`.
     * @returns undefined when the response is unexpected
     */
    protected abstract writeFile(
        branch: string,
        path: string,
        content: Uint8Array<ArrayBuffer>,
        sha?: string,
        commitMessage?: string
    ): Promise<WrittenFile | undefined>;
    protected abstract removeFile(file: FileModel | FileStub | BinFile): Promise<void>;
    protected abstract writeMove(entry: FileEntry, newPath: string): Promise<void>;
    /** writes the changes without comparing the sha of the files */
    protected abstract writeChanges(branch: string, message: string, changes: FileChange[]): Promise<void>;
    protected abstract rootDirProps(branch: string): iEntryProps;

    /** called after files of the branch were written, e.g. to load its new commit */
    protected handleBranchChanged(branch: string) {}

    @action
    reset() {
        this.entries.clear();
    }

    @action
    clearEntries(branch: string) {
        this.entries.set(branch, observable.array([], { deep: false }));
    }

    @action
    saveFile(file: FileModel, commitMessage?: string) {
        return this.createOrUpdateFile(file.path, file.content, file.branch, file.sha, commitMessage);
    }

    @action
    createOrUpdateFile(
        path: string,
        content: string | Uint8Array<ArrayBuffer>,
        branch: string,
        sha?: string,
        commitMessage?: string
    ) {
        const binContent = typeof content === 'string' ? new TextEncoder().encode(content) : content;
        const current = this.store.findEntry(branch, path) as FileModel | undefined;
        return this.writeFile(branch, path, binContent, sha, commitMessage).then(
            action((written) => {
                if (!written) {
                    return;
                }
                this.handleBranchChanged(branch);
                this.store.drafts.remove(branch, path);
                if (written.created) {
                    const file = CmsBackend.NewFileModel(written.props, binContent, this.store);
                    this._addFileEntry(branch, file);
                    if (!file.dir) {
                        this._fetchIntoTree(branch, file.path);
                    }
                    return file;
                }
                if (!current) {
                    return;
                }
                if (current.type === 'file' && typeof content === 'string') {
                    current.markSaved(written.props, content);
                    return current;
                }
                const file = CmsBackend.NewFileModel(written.props, binContent, this.store);
                this._addFileEntry(branch, file);
                // keep editing a saved file, but do not open other updated files
                // (e.g. the image and sidecar saved by the excalidraw editor)
                if (current.isEditing) {
                    file.setEditing(true);
                }
                return file;
            })
        );
    }

    @action
    deleteFile(file: FileModel | FileStub | BinFile) {
        if (file.isDummy) {
            this._rmFileEntry(file);
            return Promise.resolve();
        }
        return file
            .withApiState(() => this.removeFile(file))
            .then(
                action(() => {
                    const current = this.store.findEntry(file.branch, file.path);
                    this._rmFileEntry(current);
                })
            )
            .catch((err) => {
                console.error('Error deleting file', err);
                this.store.findEntry(file.branch, file.path)?.setApiState(ApiState.ERROR);
            });
    }

    /**
     * Moves a file or folder at once, e.g. to rename it.
     * Unsaved changes are not moved: their drafts are stored by path, see `DraftStore`.
     */
    @action
    moveEntry(entry: FileEntry, newPath: string) {
        const { branch, path } = entry;
        if (this.store.drafts.hasDraftsIn(branch, path)) {
            return Promise.reject(new Error('Ungespeicherte Änderungen zuerst speichern oder verwerfen.'));
        }
        return entry
            .withApiState(() => this.writeMove(entry, newPath))
            .then(
                action(() => {
                    this._rmEntriesIn(branch, path);
                    this.handleBranchChanged(branch);
                    if (branch === this.store.activeBranchName) {
                        this.store.triggerNavigateToFile(
                            branch,
                            movedPath(this.store.activeFilePath, path, newPath)
                        );
                    }
                    return this._fetchIntoTree(branch, newPath);
                })
            );
    }

    /**
     * Writes and deletes the files at once (on github in a single commit), e.g. an image together
     * with its excalidraw sidecar. Unlike `createOrUpdateFile`, the files are overwritten without
     * comparing their sha.
     */
    @action
    commitFiles(branch: string, message: string, changes: FileChange[]) {
        return this.writeChanges(branch, message, changes).then(
            action(() => {
                this.handleBranchChanged(branch);
                return Promise.all(changes.map((change) => this._reloadChangedEntry(branch, change)));
            })
        );
    }

    @action
    fetchDirectory(branch: string, path: string = '', force: boolean = false) {
        const before = this.repoKey;
        return this.readDirectory(branch, path).then(
            action((entries) => {
                if (before !== this.repoKey) {
                    return [];
                }
                const dir = this.store.findEntry(branch, path) as Dir | undefined;
                this._handleDirectoryResponse(entries, branch, true, force);
                if (dir) {
                    dir.setIsFetched(true);
                }
                return [];
            })
        );
    }

    @action
    fetchFile(
        file: iFile,
        editAfterFetch: boolean = false
    ): Promise<FileModel | BinFile | FileEntry[] | undefined> {
        const { branch, path } = file;
        const before = this.repoKey;
        if (path === '/') {
            if (file.type === 'file_stub') {
                this._rmFileEntry(file as FileStub);
            }
            return Promise.resolve(undefined);
        }
        if (file.isSyncing) {
            console.log('Already fetching', file.path, file.branch);
            return Promise.resolve(undefined);
        }
        return file
            .withApiState(() => this.readEntry(branch, path))
            .then(
                action((result) => {
                    if (before !== this.repoKey) {
                        return undefined;
                    }
                    if (result.type === 'dir') {
                        if (!file.isDummy) {
                            return undefined;
                        }
                        this._rmFileEntry(file as FileStub);
                        return this._handleDirectoryResponse(result.entries, branch, true, false);
                    }
                    const loaded = CmsBackend.NewFileModel(result.props, result.content, this.store) as
                        FileModel | BinFile;
                    this._addFileEntry(branch, loaded);
                    if (editAfterFetch && loaded.type === 'file') {
                        loaded.setEditing(true);
                    }
                    return loaded;
                })
            )
            .catch(
                action((err) => {
                    console.log('Error fetching file', err);
                    return undefined;
                })
            );
    }

    @action
    fetchDirectoryTree(file: FileEntry, openTree?: boolean) {
        if (file.dir) {
            return Promise.resolve();
        }

        const before = this.repoKey;
        const path = file.path;
        const branch = file.branch;
        const parts = path.split('/').slice(0, -1);
        const promises: Promise<FileEntry[]>[] = [];
        for (let i = 1; i <= parts.length; i++) {
            const dirPath = parts.slice(0, i).join('/');
            const dir = this.store.findEntry(branch, dirPath) as Dir | undefined;
            if (!dir || !dir.isFetched) {
                const res = this.fetchDirectory(branch, dirPath);
                promises.push(res);
            }
        }
        return Promise.all(promises).then(
            action(() => {
                if (before !== this.repoKey) {
                    return;
                }
                if (file.dir) {
                    let curr: Dir | undefined = file.dir;
                    while (curr) {
                        curr.setIsFetched(true);
                        if (openTree) {
                            curr.setOpen(true);
                        }
                        curr = curr.dir;
                    }
                }
            })
        );
    }

    static NewFileModel(data: FileStubProps, content: Uint8Array<ArrayBuffer> | undefined, store: CmsStore) {
        if (content === undefined) {
            return new FileStub(data, store);
        }
        if (isBinaryFile(data.path)) {
            return new BinFile({ ...data, binData: content }, store);
        }
        return new FileModel({ ...data, content: new TextDecoder().decode(content) }, store);
    }

    /**
     * Loads a new entry into the tree, e.g. after it was created or moved, together with its new folders,
     * e.g. `foo` of a new file `foo/bar.png`. Opens the folders to show the entry.
     */
    @action
    _fetchIntoTree(branch: string, path: string) {
        const entry = FileStub.DummyFile(path, branch, this.store);
        const ancestors = entry.tree.slice(0, -1);
        // the root, when no folder of the branch is loaded yet
        const closestDir = ancestors.filter((ancestor) => !!ancestor).pop();
        const closestPath = closestDir ? trimSlashes(closestDir.path) : '';
        // `fetchDirectoryTree` only loads the content of the new folders: the entry, or the first
        // new folder, is part of the content of the closest existing folder
        return this.fetchDirectory(branch, closestPath)
            .then(() => this.fetchDirectoryTree(entry, true))
            .catch((err) => console.error('Error fetching', path, err));
    }

    /**
     * Updates the tree after the change was written: a written file is replaced by a stub
     * with its new sha, its content is loaded again when it is shown.
     */
    @action
    _reloadChangedEntry(branch: string, { path, content }: FileChange) {
        this.store.drafts.remove(branch, path);
        if (content === null) {
            this._rmEntriesIn(branch, path);
            return Promise.resolve();
        }
        const parentDir = this.store.findEntry(branch, path)?.dir;
        if (parentDir) {
            return this.fetchDirectory(branch, trimSlashes(parentDir.path));
        }
        return this._fetchIntoTree(branch, path);
    }

    _createRootDir(branch: string) {
        const rootDir = new Dir(this.rootDirProps(branch), this.store);
        rootDir.setIsFetched(true);
        return rootDir;
    }

    @action
    _handleDirectoryResponse(
        entries: DirectoryEntry[],
        branch: string,
        loadRecursive: boolean,
        force: boolean
    ) {
        if (entries.length === 0) {
            return [];
        }
        if (!this.entries.has(branch)) {
            this.entries.set(branch, observable.array([this._createRootDir(branch)], { deep: false }));
        }
        const newEntries: FileEntry[] = [];
        const arr = this.entries.get(branch)!;
        entries.forEach((entry) => {
            const old = arr.find((e) => e.path === entry.path);
            if (old) {
                if (!force && old.sha === entry.sha) {
                    newEntries.push(old);
                    return;
                }
                arr.remove(old);
            }
            switch (entry.type) {
                case 'dir':
                    const dir = new Dir(entry, this.store);
                    newEntries.push(dir);
                    arr.push(dir);
                    break;
                case 'file':
                    const fstub = CmsBackend.NewFileModel(entry, undefined, this.store);
                    newEntries.push(fstub);
                    arr.push(fstub);
                    break;
            }
        });
        if (loadRecursive && newEntries.length > 0) {
            this.fetchDirectoryTree(newEntries[0], true);
        }
        return newEntries;
    }

    /**
     * This method adds the File only to the entries map - it won't create or update the file in the backend.
     */
    @action
    _addFileEntry(branch: string, file: FileEntry) {
        if (!this.entries.has(branch)) {
            this.entries.set(branch, observable.array([this._createRootDir(branch)], { deep: false }));
        }
        const old = this.store.findEntry(branch, file.path);
        if (old) {
            if (file.type === old.type && old.sha === file.sha) {
                return;
            }
            this.entries.get(branch)!.remove(old);
        }
        if (file.type === 'file') {
            this.store.drafts.restore(file);
        }
        this.entries.get(branch)!.push(file);
    }

    /**
     * This method removes the File only from the entries map - it won't delete or update the file in the backend.
     */
    @action
    _rmFileEntry(file: FileEntry | undefined) {
        if (!file || !this.entries.has(file.branch)) {
            return;
        }
        this.entries.get(file.branch)!.remove(file);
    }

    /**
     * Removes the entry and, for a folder, its content only from the entries map - like `_rmFileEntry`.
     */
    @action
    _rmEntriesIn(branch: string, path: string) {
        const entries = this.entries.get(branch);
        if (!entries) {
            return;
        }
        entries.filter((entry) => isSameOrInside(entry.path, path)).forEach((entry) => entries.remove(entry));
    }
}

export default CmsBackend;
