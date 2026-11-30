import { trimSlashes } from '@tdev-models/helpers/trimSlashes';
import { ApiState } from '@tdev-stores/iStore';
import { action, computed, observable } from 'mobx';
import { Position } from 'unist';
import { CmsStore } from '../stores/CmsStore';
import { Asset } from './Dir';
import iFile, { FileProps } from './iFile';

class File extends iFile {
    readonly type = 'file';

    _pristine: string;
    @observable accessor content: string;
    // unobserved content - always in sync with content
    refContent: string;

    @observable accessor apiState: ApiState = ApiState.IDLE;
    /**
     * can be used as a key for the cms editor component.
     */
    @observable accessor resetCounter = 0;

    /** a markdown file is shown in the source editor instead of the visual editor */
    @observable accessor showsSource = false;
    /** why the source editor is shown, e.g. the file is not valid mdx. Null when chosen by the user */
    @observable accessor sourceReason: string | null = null;

    constructor(props: FileProps, store: CmsStore) {
        super(props, store);
        this.content = props.content;
        this._pristine = props.content;
        this.refContent = props.content;
    }

    @computed
    get componentKey() {
        return `${this.branch}-${this.path}-${this.sha}-${this.resetCounter}`;
    }

    get canEdit() {
        return true;
    }

    @computed
    get isEditing() {
        return this.store.editedFile === this;
    }

    @action
    showSource(reason: string | null = null) {
        this.showsSource = true;
        this.sourceReason = reason;
    }

    /** the visual editor shows the source editor again when the file is not valid mdx */
    @action
    showVisual() {
        this.showsSource = false;
        this.sourceReason = null;
    }

    /**
     * @returns the binary data of the file, either as a Uint8Array or a string with the original,
     * non-encoded content
     */
    get fileContent(): Uint8Array | string {
        return this.content;
    }

    @action
    setEditing(editing: boolean) {
        this.store.setIsEditing(this, editing);
    }

    @action
    setContent(content: string, isInit: boolean = false) {
        this.content = content;
        this.refContent = content;
        if (isInit) {
            this._pristine = content;
            return;
        }
        this.store.drafts.sync(this);
    }

    @computed
    get isOnMainBranch() {
        if (this.store.isLocal) {
            return false;
        }
        const main = this.store.github?.defaultBranch?.name;
        if (!main) {
            return undefined;
        }
        return main === this.branch;
    }

    /** saving directly is not allowed on the default branch, see `NewBranch` */
    @computed
    get canSave() {
        return this.isDirty && !this.isOnMainBranch && !this.isSyncing && !!this.store.backend?.canWrite;
    }

    @action
    save(commitMessage?: string) {
        this.apiState = ApiState.SYNCING;
        // a saved file is usually replaced by a new model, but not when the response is unexpected
        const handleDone = action(() => {
            this.apiState = ApiState.IDLE;
        });
        this.store.backend?.saveFile(this, commitMessage).then(handleDone, handleDone);
    }

    /** `./images` next to the file, where its images are uploaded to */
    @computed
    get imageDirPath() {
        return this.resolvePath(`./${Asset.IMAGE}`);
    }

    /** the images in `./images` next to the file, loaded with `loadImages` */
    @computed
    get images(): iFile[] {
        return this.store
            .findChildren(this.branch, this.imageDirPath)
            .filter((entry): entry is Exclude<typeof entry, { type: 'dir' }> => entry.type !== 'dir')
            .filter((entry) => entry.isImage);
    }

    @action
    loadImages() {
        // the directory does not exist before the first image is uploaded
        return this.store.backend?.fetchDirectory(this.branch, this.imageDirPath).catch(() => undefined);
    }

    /** the entries of the directory at the path relative to the file, loaded with `loadDirectory` */
    entriesAt(relDirPath: string) {
        return this.store.findChildren(this.branch, this.resolvePath(relDirPath));
    }

    @action
    loadDirectory(relDirPath: string) {
        const path = trimSlashes(this.resolvePath(relDirPath));
        const dir = this.store.findEntry(this.branch, path);
        if (dir?.type === 'dir' && dir.isFetched) {
            return Promise.resolve();
        }
        // e.g. while a path is typed, the directory may not exist
        return this.store.backend?.fetchDirectory(this.branch, path).catch(() => undefined);
    }

    @computed
    get isDirty() {
        return this.content !== this._pristine;
    }

    /** shows the unsaved changes kept in the browser, see `DraftStore` */
    @action
    restoreContent(content: string) {
        this.setContent(content);
        // remounts an open editor, which keeps its own state of the content
        this.resetCounter++;
    }

    @action
    reset() {
        if (this._pristine) {
            this.setContent(this._pristine);
            this.resetCounter++;
        }
    }

    contentAt(position: Position) {
        const { start, end } = position;
        if (start.offset !== undefined && end.offset !== undefined) {
            return this.content.slice(start.offset, end.offset);
        }
        return this.content.split('\n')[start.line - 1].slice(start.column - 1, end.column);
    }

    get props(): FileProps {
        return {
            name: this.name,
            path: this.path,
            url: this.url,
            git_url: this.gitUrl,
            html_url: this.htmlUrl,
            sha: this.sha,
            download_url: this.downloadUrl,
            size: this.size,
            content: this.content
        };
    }
}

export default File;
