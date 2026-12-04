import { Access, DocumentType, TypeDataMapping, type TypeModelMapping } from '@tdev-api/document';
import { DocumentRootBase as DocumentRootProps } from '@tdev-api/documentRoot';
import { isDummyId } from '@tdev-hooks/useDummyId';
import { DocumentRootStore } from '@tdev-stores/DocumentRootStore';
import { orderBy } from 'es-toolkit/array';
import { Hashery } from 'hashery';
import { action, computed, observable } from 'mobx';
import { highestAccess, leveledAccess, NoneAccess, ROAccess, RWAccess } from './helpers/accessPolicy';

/**
 * removes react specific props from the object:
 * - children
 * - props
 * - ref
 */
// const sanitizedProps = (props: any) => {
//     if (props.props) {
//         console.log('sanitizedProps called with props:', props, props.props);
//     }
//     const {
//         children,
//         // ref,
//         // className,
//         // style,
//         suppressContentEditableWarning,
//         suppressHydrationWarning,
//         dangerouslySetInnerHTML,
//         ...rest
//     } = props;
//     return rest;
// };

export const MetaHasher = new Hashery({
    cache: { enabled: true, maxSize: 500 }
});

interface BaseMetaProps {
    access?: Access;
    readonly?: boolean;
    pagePosition?: number;
}

export abstract class TypeMeta<T extends DocumentType> {
    readonly pagePosition: number;
    readonly props: BaseMetaProps;
    type: T;
    access?: Access;
    constructor(type: T, props: BaseMetaProps = {}, useMinimalProps: boolean = false) {
        this.type = type;
        this.access = props.access ?? (props.readonly ? Access.RO_User : undefined);
        this.pagePosition = props.pagePosition || 0;
        this.props = useMinimalProps ? { access: this.access, pagePosition: this.pagePosition } : props;
    }
    abstract get defaultData(): TypeDataMapping[T];
}

class DocumentRoot<T extends DocumentType> {
    readonly store: DocumentRootStore;
    readonly id: string;
    readonly meta: TypeMeta<T>;
    readonly _metaHash: string;
    /**
     * dummy document roots are used to create new documents, which should not be
     * persisted to the api.
     * This is useful to support interactive behavior even for not logged in users or
     * in offline mode.
     */
    readonly isDummy: boolean;
    readonly initializedAt: number;

    @observable accessor isLoaded: boolean = false;
    @observable accessor _access: Access;
    @observable accessor _sharedAccess: Access;

    constructor(props: DocumentRootProps, meta: TypeMeta<T>, store: DocumentRootStore, isDummy?: boolean) {
        this.store = store;
        this.meta = meta;
        this._metaHash = MetaHasher.toHashSync(meta.props);
        this.id = props.id;
        this._access = props.access;
        this._sharedAccess = props.sharedAccess;
        this.isDummy = !!isDummy;
        this.initializedAt = Date.now();
        if (!isDummy) {
            this.setLoaded();
        }
    }

    @computed
    get isLoadable() {
        return !isDummyId(this.id) && this.store.root.sessionStore.isLoggedIn;
    }

    @action
    setLoaded() {
        this.isLoaded = true;
    }

    get type() {
        return this.meta.type;
    }

    get isUnknown() {
        return this.type === '_unknown_';
    }

    get access() {
        return highestAccess(new Set([this._access]), this.meta.access);
    }

    get rootAccess() {
        return this._access;
    }

    @action
    setRootAccess(access: Access, skipSave: boolean = false) {
        if (this._access === access) {
            return Promise.resolve();
        }
        this._access = access;
        if (skipSave) {
            return Promise.resolve();
        }
        return this.save();
    }

    get sharedAccess() {
        return this._sharedAccess;
    }

    @action
    setSharedAccess(access: Access, skipSave: boolean = false) {
        if (this._sharedAccess === access) {
            return Promise.resolve();
        }
        this._sharedAccess = access;
        if (skipSave) {
            return Promise.resolve();
        }
        return this.save();
    }

    get loadStatus() {
        return this.store.apiStateFor(`load-${this.id}`);
    }

    get userPermissions() {
        return this.store.root.permissionStore.userPermissionsByDocumentRoot(this.id);
    }

    get groupPermissions() {
        return this.store.root.permissionStore.groupPermissionsByDocumentRoot(this.id);
    }

    @computed
    get pages() {
        return this.store.root.pageStore.pages.filter((p) => p.documentRootConfigs.has(this.id));
    }

    /**
     * Map of page paths to their position in this document root
     */
    @computed
    get pagePositions() {
        return new Map<string, number>(
            this.pages.map((p) => [p.path, p.documentRootConfigs.get(this.id)!.position])
        );
    }

    @computed
    get permissions() {
        return [...this.store.currentUsersPermissions(this.id)];
    }

    @computed
    get permission() {
        return highestAccess(new Set([...this.permissions.map((p) => p.access), this.access]));
    }

    /**
     * use this when you want current user's shared permission. It handles correct leveling
     * of access between the document root's access and the shared access.
     */
    @computed
    get sharedPermission() {
        if (NoneAccess.has(this.permission) || NoneAccess.has(this.sharedAccess)) {
            return leveledAccess(Access.None_DocumentRoot, this.permission);
        }

        if (ROAccess.has(this.permission) || ROAccess.has(this.sharedAccess)) {
            return leveledAccess(Access.RO_DocumentRoot, this.permission);
        }
        return leveledAccess(this.sharedAccess, this.permission);
    }

    permissionsForUser(userId: string) {
        return [...this.store.usersPermissions(this.id, userId)];
    }

    permissionForUser(userId: string) {
        return highestAccess(new Set([...this.permissionsForUser(userId).map((p) => p.access), this.access]));
    }

    @computed
    get documents() {
        if (!this.viewedUserId && !this.isDummy) {
            return [];
        }
        const all = this.store.root.documentStore.findByDocumentRoot(this.id);
        const docs = all.filter((d) => {
            return this.isDummy || d.authorId === this.viewedUserId || !NoneAccess.has(this.sharedPermission);
        });
        return docs;
    }

    /**
     * All documents which are related to this document root.
     * This method should be used only for admin users or when the author-filtering is
     * applied afterwards.
     */
    get allDocuments() {
        if (!this.store.root.userStore.current?.hasElevatedAccess) {
            return this.documents;
        }
        return this.store.root.documentStore.findByDocumentRoot(this.id);
    }

    /**
     * The main documents of all authors, see #allDocuments for the access restrictions.
     */
    @computed
    get allMainDocuments(): TypeModelMapping[T][] {
        return this.allDocuments.filter((d) => d.isMain) as TypeModelMapping[T][];
    }

    /**
     * TODO: replace this placeholder to the currently viewed user
     * @default: should return the current viewed user id
     *      --> this is for users the current user id
     *      --> this is for admins the current viewed user id
     */
    @computed
    get viewedUserId() {
        return this.store.root.userStore.viewedUserId;
    }

    @computed
    get mainConstrainedDocuments() {
        return orderBy(
            this.documents.filter((d) => d.uniqOnRoot === 'main'),
            ['createdAt', 'id'],
            ['asc', 'asc']
        );
    }

    @computed
    get mainDocuments(): TypeModelMapping[T][] {
        const type = this.meta.type;
        return orderBy(
            this.mainConstrainedDocuments.filter((d) => d.type === type) as TypeModelMapping[T][],
            ['createdAt', 'id'],
            ['asc', 'asc']
        );
    }

    @computed
    get mainDocument() {
        return this.mainDocuments.find((d) => d.authorId === this.viewedUserId);
    }

    @computed
    get sharedMainDocuments() {
        return this.mainDocuments.filter((d) => d.authorId !== this.viewedUserId);
    }

    @action
    save() {
        return this.store.save(this).catch(() => console.log('Failed to update document root'));
    }

    @computed
    get hasReadAccess() {
        return RWAccess.has(this.permission) || ROAccess.has(this.permission);
    }

    /**
     * true when the api answered and the current user has no access at all,
     * as opposed to the document root still loading.
     * Unlike `iDocument.canDisplay`, this works before any document exists.
     */
    @computed
    get isAccessDenied() {
        if (this.isDummy || this.store.root.userStore.isUserSwitched) {
            return false;
        }
        return NoneAccess.has(this.permission);
    }

    @computed
    get hasRWAccess() {
        if (this.store.root.userStore.isUserSwitched) {
            return false;
        }
        return RWAccess.has(this.permission);
    }

    @computed
    get hasAdminOrRWAccess() {
        return this.hasRWAccess || !!this.store.root.userStore.current?.hasElevatedAccess;
    }

    /**
     * returns true if the document root is loaded and the current user has admin or RW access.
     */
    @computed
    get _canInitializeDocuments() {
        if (!this.store.root.userStore.current || this.store.root.userStore.isUserSwitched) {
            return false;
        }
        return this.isLoaded && !this.isDummy && this.hasAdminOrRWAccess;
    }

    @computed
    get _needsInitialDocumentCreation() {
        return this._canInitializeDocuments && !this.mainDocument;
    }

    @computed
    get _triggerDocumentReload() {
        return `${this.mainDocument?.id}-${this.store.root.userStore.viewedUserId}`;
    }
}

export default DocumentRoot;
