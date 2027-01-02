import { Document as DocumentProps, DocumentType, TypeDataMapping } from '@tdev-api/document';
import { isDummyId, isTempId } from '@tdev-hooks/useDummyId';
import DocumentStore from '@tdev-stores/DocumentStore';
import { ApiState } from '@tdev-stores/iStore';
import { debounce, isEqual, type DebouncedFunc } from 'es-toolkit/compat';
import { action, computed, IReactionDisposer, observable, observableRef, reaction } from 'mobx';
import { NoneAccess, ROAccess, RWAccess } from './helpers/accessPolicy';
import type iSideEffect from './SideEffects/iSideEffect';

/** The data as the api returns it, e.g. without the class of a Quill delta. */
const asApiData = (data: unknown): unknown => JSON.parse(JSON.stringify(data));

/**
 * normally, save only once all 1000ms
 */
const SAVE_DEBOUNCE_TIME = 1000;
const STATE_RESET_DELAY = 1500;

export enum Source {
    LOCAL = 'local',
    API = 'api'
}
abstract class iDocument<Type extends DocumentType> {
    readonly localObjectId: string;
    readonly store: DocumentStore;
    readonly id: string;
    readonly authorId: string;
    readonly parentId: string | null | undefined;
    readonly documentRootId: string;
    readonly type: Type;
    readonly uniqOnRoot: string | null;
    readonly uniqOnParent: string | null;
    /** The last data known to be on the server, see `trackSaved`. */
    @observableRef accessor _pristine: TypeDataMapping[Type];
    /** The first data sent since the last confirmed save: on the server too, if only the answer got lost. */
    @observableRef private accessor unconfirmed: TypeDataMapping[Type] | undefined = undefined;

    readonly createdAt: Date;

    /**
     * save the model only after 1 second of "silence" (=no edits during this period)
     * or after 5s of permanent editing...
     *
     * Save     :                  v                                                v
     * Time [s] :    0        1        2        3        4        5        6        7
     * Edits    :    |||  |            |||   ||  |  |     ||  ||||  |||    ||  ||| |||||
     */
    saveFn: DebouncedFunc<typeof iDocument.prototype._save>;
    private isSavePending: boolean = false;
    private isDisposed: boolean = false;
    private stateResetTimeout: ReturnType<typeof setTimeout> | undefined;

    @observable accessor state: ApiState = ApiState.IDLE;

    sideEffects = observable.array<iSideEffect<Type>>([], { deep: false });

    @observableRef accessor updatedAt: Date;
    readonly stateDisposer: IReactionDisposer;
    constructor(
        props: DocumentProps<Type>,
        store: DocumentStore,
        saveDebounceTime: number = SAVE_DEBOUNCE_TIME
    ) {
        this.localObjectId = crypto.randomUUID();
        this.store = store;
        this.id = props.id;
        this.authorId = props.authorId;
        this.uniqOnRoot = props.uniqOnRoot ? props.uniqOnRoot : null;
        this.uniqOnParent = props.uniqOnParent ? props.uniqOnParent : null;
        this.parentId = props.parentId;
        this.documentRootId = props.documentRootId;
        this.type = props.type;
        this._pristine = props.data || {};

        this.createdAt = new Date(props.createdAt);
        this.updatedAt = new Date(props.updatedAt);
        this.saveFn = debounce(action(this._save), saveDebounceTime, {
            leading: false,
            trailing: true,
            maxWait: 5 * saveDebounceTime
        });
        this.stateDisposer = reaction(
            () => this.state,
            (state) => this.scheduleStateReset(state)
        );
    }

    get isDummy() {
        return isDummyId(this.id);
    }

    get isLoadable() {
        return !isTempId(this.id) && this.store.canSave;
    }

    @computed
    get props(): DocumentProps<Type> {
        return {
            id: this.id,
            authorId: this.authorId,
            parentId: this.parentId,
            documentRootId: this.documentRootId,
            type: this.type,
            data: this.data,
            createdAt: this.createdAt.toISOString(),
            updatedAt: this.updatedAt.toISOString()
        };
    }

    @computed
    get isPresenting() {
        return this.store.root.studentGroupStore.presentedDocumentIds.has(this.id);
    }

    @computed
    get presentingGroups() {
        return this.store.root.studentGroupStore.presentableStudentGroups.filter(
            (g) => g.presentedDocumentId === this.id
        );
    }

    @action
    reset() {
        this.setData({ ...this._pristine }, Source.LOCAL);
    }

    @action
    registerSideEffect(se: iSideEffect<Type>) {
        const old = this.sideEffects.find((s) => s.name === se.name);
        if (old) {
            this.sideEffects.remove(old);
        }
        this.sideEffects.push(se);
    }

    abstract get data(): TypeDataMapping[Type];

    abstract setData(data: TypeDataMapping[Type], from: Source, updatedAt?: Date): void;

    postUpdate<T extends Record<string, unknown>>(meta?: T) {
        // Implementation for post-update logic
    }

    @computed
    get derivedData() {
        return this.sideEffects.reduce((acc, se) => {
            return se.transformer(acc);
        }, this.data);
    }

    @computed
    get isDirty() {
        return !isEqual(this._pristine, this.data);
    }

    /** Also true if a change was undone while it is unclear whether the server received it. */
    @computed
    get hasUnsavedChanges(): boolean {
        return this.isDirty || this.unconfirmed !== undefined;
    }

    /**
     * Whether data loaded from the server is a version this model sent or received, so that it did not
     * change there since. Compares the data, as `updatedAt` holds the time of this device after a change.
     */
    isSyncedVersion(serverData: unknown): boolean {
        return [this._pristine, this.unconfirmed].some(
            (data) => data !== undefined && isEqual(asApiData(data), serverData)
        );
    }

    @action
    trackSent(data: TypeDataMapping[Type]) {
        this.unconfirmed ??= data;
    }

    /** The server has the data. */
    @action
    trackSaved(data: TypeDataMapping[Type]) {
        this._pristine = data;
        this.unconfirmed = undefined;
    }

    @computed
    get isMain() {
        return this.uniqOnRoot === 'main' && this.root?.type === this.type;
    }

    @computed
    get root() {
        return this.store.root.documentRootStore.find(this.documentRootId);
    }

    @computed
    get parent() {
        return this.store.find(this.parentId);
    }

    @computed
    get children() {
        return this.store.byParentId(this.id);
    }

    get isInitialized() {
        /**
         * only return true if the models root document is present in the store...
         * -> maybe the root document is not yet loaded, then this model
         *   should not be displayed...
         */
        return !!this.root && this.root.isLoaded;
    }

    @computed
    get canEdit() {
        if (!this.root) {
            return false;
        }
        if (this.sideEffects.some((se) => !se.canEdit)) {
            return false;
        }
        if (ROAccess.has(this.root.meta.access)) {
            return false;
        }
        if (this.root.isDummy) {
            return RWAccess.has(this.root.permission);
        }
        if (!this.store.root.userStore.current) {
            return RWAccess.has(this.root.access);
        }
        const userId = this.store.root.userStore.current?.id;
        if (this.authorId === userId) {
            return RWAccess.has(this.root.permission);
        }
        return RWAccess.has(this.root.sharedPermission);
    }

    @computed
    get canDisplay() {
        if (!this.root) {
            return true;
        }
        const userStore = this.store.root.userStore;
        if (!userStore.current) {
            return !NoneAccess.has(this.root._access);
        }
        if (this.authorId === userStore.current.id) {
            return !NoneAccess.has(this.root.permission);
        }
        return !NoneAccess.has(this.root.sharedPermission);
    }

    get author() {
        return this.store.root.userStore.find(this.authorId);
    }

    @action
    cleanup(deep?: boolean) {
        if (!this.isDisposed) {
            // Cleanup retires a deleted or replaced model; its queued data must not be saved later.
            this.isDisposed = true;
            this.saveFn.cancel();
            this.isSavePending = false;
            this.stateDisposer();
            this.clearStateResetTimeout();
        }
        if (!deep) {
            return;
        }

        const children = [...this.children];
        children.forEach((child) => {
            this.store.removeFromStore(child, true);
        });
    }

    @action
    save(skipStreamUpdate: boolean = false, onBeforeSave?: (() => Promise<void>) | undefined) {
        if (this.isDisposed) {
            return;
        }
        this.isSavePending = true;
        const res = this.saveFn(onBeforeSave);
        if (!skipStreamUpdate) {
            this.streamUpdate();
        }
        return res;
    }

    @action
    streamUpdate() {
        if (this.isDisposed || !this.isPresenting) {
            return;
        }

        this.presentingGroups.forEach((g) => {
            this.store.root.socketStore.streamUpdate(g.id, {
                id: this.id,
                data: this.data
            });
        });
    }

    @action
    saveNow() {
        if (this.isDisposed) {
            return Promise.resolve(false);
        }
        if (!this.isSavePending) {
            this.save();
        }
        return this.saveFn.flush() ?? Promise.resolve();
    }

    @action
    _save(onBeforeSave: () => Promise<void> = () => Promise.resolve()) {
        if (this.isDisposed) {
            return Promise.resolve(false);
        }
        this.isSavePending = false;
        this.state = ApiState.SYNCING;
        return onBeforeSave()
            .then(() => this.savePreparedDocument())
            .catch((e) => {
                if (!this.isDisposed) {
                    console.warn('OnBeforeSave failed for', this.id, e);
                }
                return false;
            });
    }

    private scheduleStateReset(state: ApiState) {
        this.clearStateResetTimeout();
        if (this.isDisposed || state === ApiState.IDLE) {
            return;
        }

        this.stateResetTimeout = setTimeout(
            action(() => {
                this.stateResetTimeout = undefined;
                if (this.isDisposed) {
                    return;
                }
                this.state = ApiState.IDLE;
            }),
            STATE_RESET_DELAY
        );
    }

    private clearStateResetTimeout() {
        clearTimeout(this.stateResetTimeout);
        this.stateResetTimeout = undefined;
    }

    private savePreparedDocument(): Promise<boolean> {
        if (this.isDisposed) {
            return Promise.resolve(false);
        }

        return this.store.save(this).then(
            action((result) => {
                if (this.isDisposed) {
                    return false;
                }
                if (result === 'error') {
                    this.state = ApiState.ERROR;
                    return false;
                }

                this.state = ApiState.SUCCESS;
                return true;
            })
        );
    }
}

export default iDocument;
