import siteConfig from '@generated/docusaurus.config';
import { IS_DEV_SERVER_FS_AVAILABLE } from '@tdev-api/devServerFs';
import { trimSlashes } from '@tdev-models/helpers/trimSlashes';
import iStore, { ApiState } from '@tdev-stores/iStore';
import { RootStore } from '@tdev-stores/rootStore';
import ViewStore from '@tdev-stores/ViewStores';
import _ from 'es-toolkit/compat';
import { action, computed, observable, observableRef, reaction } from 'mobx';
import { computedFn } from 'mobx-utils';
import {
    logout as apiGithubLogout,
    githubToken as apiGithubToken,
    load as apiLoadSettings,
    CmsSettings,
    FullCmsSettings
} from '../api/cms';
import BinFile from '../models/BinFile';
import CmsBackend from '../models/CmsBackend';
import {
    type CmsLocation,
    isLocalLocation,
    LOCAL_BRANCH,
    LOCAL_REPOSITORY,
    SITE_REPOSITORY
} from '../models/cmsLocation';
import Dir from '../models/Dir';
import { default as FileModel } from '../models/File';
import FileStub from '../models/FileStub';
import Github from '../models/Github';
import { compressImage, isCompressibleImage } from '../models/helpers';
import iEntry from '../models/iEntry';
import iFile from '../models/iFile';
import LocalBackend from '../models/LocalBackend';
import PartialSettings from '../models/PartialSettings';
import Settings from '../models/Settings';
import { DraftStore } from './DraftStore';
import { default as CmsViewStore } from './ViewStore';
import { VisitStore } from './VisitStore';

const { organizationName, projectName } = siteConfig;
if (!organizationName || !projectName) {
    throw new Error('"organizationName" and "projectName" must be set in docusaurus.config.ts');
}

/** opened for a repository without a branch and a file, the first one found, ignoring the case */
const README_NAMES = ['readme.md', 'readme.mdx'];

const startPathKey = (repo: string, branch: string) => `${repo}:${branch}`;

/** a navigation requested by the store, applied to the url by `useRequestedNavigation` */
export interface NavigationRequest {
    location: CmsLocation;
    /** e.g. to replace an invalid location in the history */
    replace: boolean;
}

export class CmsStore extends iStore<'logout' | `load-settings` | `load-token`> {
    readonly rootViewStore: ViewStore;
    @observable accessor repoOwner: string = organizationName!;
    @observable accessor repoName: string = projectName!;
    @observableRef accessor settings: Settings | undefined;
    @observableRef accessor partialSettings: PartialSettings | undefined;
    @observableRef accessor github: Github | undefined;
    /** the site directory, edited through the dev server in dev mode */
    readonly localBackend: LocalBackend | undefined;
    /** the site directory is opened instead of a github repository, see `LOCAL_REPOSITORY` */
    @observable accessor isLocal = false;
    @observableRef accessor viewStore: CmsViewStore;
    readonly drafts: DraftStore;
    readonly visits = new VisitStore();

    @observable accessor initialized = false;
    @observableRef accessor requestedNavigation: NavigationRequest | undefined = undefined;
    /** the location of the url, see `open` */
    @observable accessor activeBranchName: string | undefined = undefined;
    @observable accessor activeFilePath = '';
    /** by `repo:branch`, the readme or `''` for the root directory, see `startLocationOf` */
    private readonly startPaths = observable.map<string, string>();

    constructor(store: ViewStore) {
        super();
        this.viewStore = new CmsViewStore(this);
        this.rootViewStore = store;
        this.drafts = new DraftStore(this);
        this.localBackend = IS_DEV_SERVER_FS_AVAILABLE ? new LocalBackend(this) : undefined;
        reaction(
            () => [this.repoKey, this.activeBranchName, this.backend] as const,
            ([repo, branch, backend]) => {
                if (branch && backend) {
                    backend.fetchDirectory(branch).catch((err) => {
                        console.log(`invalid branch ${branch}, opening the default branch`, err);
                        this.handleInvalidBranch(repo, branch);
                    });
                }
            }
        );
        reaction(
            () => [this.repoKey, this.activeBranchName, this.activeFilePath, this.backend] as const,
            ([repo, branch, path, backend]) => {
                if (path && branch && backend) {
                    const dummy = FileStub.DummyFile(path, branch, this, false);
                    this.fetchFile(dummy).then(() => {
                        if (dummy.apiState === ApiState.ERROR) {
                            this.handleInvalidPath(repo, branch, path);
                        }
                    });
                }
            }
        );
        reaction(
            () => this.settings?.token,
            action((token) => {
                if (token) {
                    this._initializeGithub();
                }
            })
        );
    }

    get root(): RootStore {
        return this.rootViewStore.root;
    }

    @computed
    get repoKey() {
        if (this.isLocal) {
            return LOCAL_REPOSITORY;
        }
        return `${this.repoOwner}/${this.repoName}`;
    }

    /**
     * Where the files are read and written. Git features (branches, pull requests, permissions)
     * are only available through `github`, they are not shown for the local backend.
     */
    @computed
    get backend(): CmsBackend | undefined {
        return this.isLocal ? this.localBackend : this.github;
    }

    /**
     * Opens the location of the url and remembers it, also before the login.
     * A location without a branch is redirected to the default branch, see `CmsRoute`.
     */
    @action
    open(location: CmsLocation) {
        if (isLocalLocation(location)) {
            this.openLocal(location.path);
            return;
        }
        this.closeLocal();
        this.configureRepo(location.repo);
        this.visits.visit(location);
        if (!location.branch) {
            return;
        }
        this.activeBranchName = location.branch;
        this.activeFilePath = location.path;
        this.refreshTokenIfNeeded();
    }

    /**
     * Reloads the files changed outside of the cms while the local backend is open,
     * e.g. while the cms is shown. @returns the function to stop watching
     */
    watchLocalChanges() {
        const disposeReaction = reaction(
            () => this.isLocal,
            (isLocal) => {
                if (isLocal) {
                    this.localBackend?.startWatching();
                } else {
                    this.localBackend?.stopWatching();
                }
            },
            { fireImmediately: true }
        );
        return () => {
            disposeReaction();
            this.localBackend?.stopWatching();
        };
    }

    @action
    navigateTo(location: CmsLocation, replace = false) {
        this.requestedNavigation = { location, replace };
    }

    /** the default branch, once the repository is loaded */
    defaultBranchOf(repo: string) {
        if (repo !== this.repoKey) {
            return undefined;
        }
        if (this.isLocal) {
            return LOCAL_BRANCH;
        }
        return this.github?.defaultBranchName;
    }

    /**
     * The location a request without a branch is redirected to: the default branch, with its readme
     * when no file is requested. Undefined while loading, see `loadStartPath`.
     */
    startLocationOf(request: CmsLocation): CmsLocation | undefined {
        const branch = this.defaultBranchOf(request.repo);
        if (!branch) {
            return undefined;
        }
        if (request.path) {
            return { ...request, branch };
        }
        const path = this.startPaths.get(startPathKey(request.repo, branch));
        if (path === undefined) {
            return undefined;
        }
        return { ...request, branch, path };
    }

    /** a repository without a readme or with an unreadable root directory opens the root directory */
    @action
    loadStartPath(repo: string) {
        const { github } = this;
        const branch = this.defaultBranchOf(repo);
        if (!github || !branch || this.startPaths.has(startPathKey(repo, branch))) {
            return;
        }
        github
            .fetchDirectory(branch)
            .then(() => this.readmePath(branch))
            .catch(() => '')
            .then(action((path) => this.startPaths.set(startPathKey(repo, branch), path)));
    }

    /** e.g. a repository without access: its visits are forgotten, the site's repository is opened */
    @action
    handleRepoNotFound(repo: string) {
        this.visits.forgetRepo(repo);
        if (repo !== this.repoKey || repo === SITE_REPOSITORY) {
            return;
        }
        this.navigateTo({ repo: SITE_REPOSITORY, path: '' }, true);
    }

    @action
    _initializeGithub() {
        if (!this.settings || this.settings.isExpired) {
            return;
        }
        this.github = new Github(this.settings.token, this);
        this.github.load();
    }

    @computed
    get userName() {
        return this.settings?.userId;
    }

    @action
    logoutGithub() {
        this.withAbortController(`logout`, (ct) => {
            return apiGithubLogout(ct.signal).then(
                action(({ data }) => {
                    this.handleSettingsChange(data);
                })
            );
        });
    }

    @action
    handleSettingsChange(data: Partial<CmsSettings>) {
        this.partialSettings = new PartialSettings(data as CmsSettings, this);
        if (data.token && data.tokenExpiresAt) {
            this.settings = new Settings(data as FullCmsSettings, this);
            return this.settings;
        } else {
            this.clearAccessToken();
        }
        return null;
    }

    @action
    fetchFile(fToLoad: iFile) {
        const backend = this.backend;
        if (!backend) {
            return Promise.resolve(undefined);
        }
        return backend.fetchFile(fToLoad).then((file) => {
            if (Array.isArray(file)) {
                // we loaded a directory, everything is fine...
            } else if (file && file.isFile()) {
                if (file.dir) {
                    return file.dir.fetchDirectory()?.then(() => file);
                } else {
                    return backend.fetchDirectoryTree(file, true).then(() => {
                        return file;
                        // return file.dir?.fetchDirectory()?.then(() => file);
                    });
                }
            }
        });
    }

    @action
    clearAccessToken() {
        this.github = undefined;
        this.settings = undefined;
    }

    @action
    triggerNavigateToFile(branch: string, filePath?: string | null) {
        if (this.activeBranchName === branch && this.activeFilePath === (filePath || '')) {
            return;
        }
        this.navigateTo({ repo: this.repoKey, branch, path: filePath || '' });
    }

    @computed
    get activeBranch() {
        // a github branch named like the local branch is no branch of the site directory
        if (!this.activeBranchName || this.isLocal) {
            return undefined;
        }
        return this.findBranch(this.activeBranchName);
    }

    @computed
    get canModifyActiveBranch() {
        if (this.root.userStore.current?.hasElevatedAccess) {
            return true;
        }
        return !this.isOnDefaultBranch;
    }

    @computed
    get isOnDefaultBranch() {
        if (this.isLocal) {
            return false;
        }
        return !!this.activeBranch?.isDefault;
    }

    @computed
    get branchEntries() {
        if (!this.activeBranchName || !this.backend) {
            return [] as (Dir | FileModel)[];
        }
        return this.backend.entries.get(this.activeBranchName) || [];
    }

    @computed
    get branchNames(): string[] {
        return this.github?.branches.map((b) => b.name) || [];
    }

    /**
     * all files belonging to the current branch and located at the root level
     */
    @computed
    get branchesRootEntries() {
        if (!this.backend) {
            return [];
        }
        return _.orderBy(
            this.branchEntries.filter((e) => e.level === 1) || [],
            ['type', 'name'],
            ['asc', 'asc']
        );
    }

    @computed
    get rootDir() {
        return this.findEntry<Dir>(this.activeBranchName, '/');
    }

    @action
    setBranch(name: string) {
        this.triggerNavigateToFile(name, this.activeFilePath);
    }

    @action
    fetchAccessToken(code: string) {
        return this.withAbortController(`load-token`, (ct) => {
            return apiGithubToken(code, ct.signal)
                .then(
                    action(({ data }) => {
                        if (data.token && data.tokenExpiresAt) {
                            this.settings = new Settings(data as FullCmsSettings, this);
                            return this.settings;
                        }
                        return null;
                    })
                )
                .catch((err) => {
                    console.error(err);
                    return null;
                });
        });
    }

    findEntry = computedFn(function <T = Dir | FileModel | BinFile | FileStub>(
        this: CmsStore,
        branch?: string,
        path?: string
    ): T | undefined {
        if (!path || !branch || !this.backend?.entries.has(branch)) {
            return undefined;
        }
        const fPath = trimSlashes(path);
        return this.backend.entries.get(branch)!.find((entry) => entry.path === fPath) as T;
    });

    /**
     * The entries of the folder. Placeholders of files that are loading or do not exist are left out,
     * e.g. of an image that was just renamed, see `useAssetFile`.
     */
    findChildren = computedFn(function (
        this: CmsStore,
        branch: string,
        parentPath: string
    ): (Dir | FileModel | BinFile | FileStub)[] {
        if (!this.backend?.entries.has(branch)) {
            return [];
        }
        const refPath = trimSlashes(parentPath);
        const isPlaceholder = (entry: Dir | iFile) => entry.type !== 'dir' && entry.isDummy;
        return _.orderBy(
            this.backend.entries
                .get(branch)!
                .filter((entry) => entry.parentPath === refPath && !isPlaceholder(entry)),
            [(e) => (e.type === 'dir' ? 1 : -1), 'name'],
            ['desc', 'asc']
        );
    });

    findPr = computedFn(function (this: CmsStore, prNumber: number) {
        return this.github?.PRs.find((pr) => pr.number === prNumber);
    });

    findBranch = computedFn(function (this: CmsStore, branch: string) {
        return this.github?.branches.find((b) => b.name === branch);
    });

    findPrByBranch = computedFn(function (this: CmsStore, branch: string) {
        return this.github?.PRs.find((pr) => pr.branchName === branch);
    });

    @action
    setIsEditing(file: FileModel | FileStub, isEditing: boolean) {
        this.triggerNavigateToFile(file.branch, isEditing ? file.path : null);
    }

    @action
    setActiveEntry(entry: iEntry, reload = false) {
        if (reload) {
            this.backend?.clearEntries(entry.branch);
        }
        this.triggerNavigateToFile(entry.branch, entry.path);
    }

    @computed
    get activeEntry() {
        return this.editedFile || this.rootDir;
    }

    @computed
    get editedFile() {
        return this.findEntry<FileModel | BinFile | FileStub>(this.activeBranchName, this.activeFilePath);
    }

    @action
    initialize() {
        if (this.initialized) {
            return;
        }
        this.loadSettings()
            .then(
                action((res) => {
                    this.initialized = true;
                })
            )
            .catch((err) => {
                console.log('err from loadSettings', err);
            });
    }

    @computed
    get needsGithubLogin() {
        return this.initialized && !this.settings;
    }

    @action
    loadSettings() {
        return this.withAbortController(`load-settings`, (ct) => {
            return apiLoadSettings(ct.signal).then(
                action(({ data }) => {
                    return this.handleSettingsChange(data);
                })
            );
        });
    }

    /**
     * Uploads a new file, images are compressed to < 1 MB when `compress` is set.
     * Rejects when the upload fails, e.g. because the path is already taken.
     */
    @action
    uploadFile(file: File, path: string, branch: string, compress: boolean) {
        const { backend } = this;
        if (!backend) {
            return Promise.resolve(undefined);
        }
        const toUpload = compress && isCompressibleImage(file) ? compressImage(file) : Promise.resolve(file);
        return toUpload
            .then((data) => data.arrayBuffer())
            .then((binData) => {
                return backend.createOrUpdateFile(
                    path,
                    new Uint8Array(binData),
                    branch,
                    undefined,
                    `Upload ${path}`
                );
            });
    }

    @action
    private openLocal(path: string) {
        this.isLocal = true;
        this.activeBranchName = LOCAL_BRANCH;
        this.activeFilePath = path;
    }

    /** the local branch does not exist in the github repository */
    @action
    private closeLocal() {
        if (!this.isLocal) {
            return;
        }
        this.isLocal = false;
        this.activeBranchName = undefined;
        this.activeFilePath = '';
    }

    @action
    private configureRepo(repo: string) {
        if (this.repoKey === repo) {
            return;
        }
        const [owner, name] = repo.split('/');
        this.github?.reset();
        this.startPaths.clear();
        this.activeBranchName = undefined;
        this.activeFilePath = '';
        this.repoOwner = owner;
        this.repoName = name;
        this.github?.load();
    }

    private readmePath(branch: string) {
        const rootEntries = this.findChildren(branch, '/');
        const readmes = README_NAMES.map((name) =>
            rootEntries.find((entry) => entry.name.toLowerCase() === name)
        );
        return readmes.find(Boolean)?.path ?? '';
    }

    /** the token is refreshed by loading the settings, see the cms api */
    private refreshTokenIfNeeded() {
        if (this.settings?.needsRefresh) {
            this.loadSettings();
        }
    }

    /** the location is forgotten, the default branch is opened (with the same path) */
    @action
    private handleInvalidBranch(repo: string, branch: string) {
        if (repo !== this.repoKey || branch !== this.activeBranchName) {
            return;
        }
        this.visits.forget(repo, branch);
        const defaultBranch = this.defaultBranchOf(repo);
        if (branch === defaultBranch) {
            return;
        }
        this.navigateTo({ repo, branch: defaultBranch, path: this.activeFilePath }, true);
    }

    /** the root directory of the branch is opened instead, which replaces the visit */
    @action
    private handleInvalidPath(repo: string, branch: string, path: string) {
        if (repo !== this.repoKey || branch !== this.activeBranchName || path !== this.activeFilePath) {
            return;
        }
        this.navigateTo({ repo, branch, path: '' }, true);
    }
}
