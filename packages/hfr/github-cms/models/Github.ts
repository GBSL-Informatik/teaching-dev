import { RestEndpointMethodTypes as GhTypes, Octokit } from '@octokit/rest';
import { ApiState } from '@tdev-stores/iStore';
import { action, computed, observable, observableRef } from 'mobx';
import { CmsStore } from '../stores/CmsStore';
import BinFile from './BinFile';
import Branch from './Branch';
import CmsBackend, {
    type BackendCapabilities,
    type FileChange,
    type FileEntry,
    type ReadResult
} from './CmsBackend';
import { default as FileModel } from './File';
import FileStub from './FileStub';
import PR from './PR';
import { base64ToBytes, convertToBase64 } from './helpers';

export type GhRepo = GhTypes['repos']['get']['response']['data'];
export type GhBranch = GhTypes['repos']['listBranches']['response']['data'][number];
export type GhPr =
    GhTypes['pulls']['list']['response']['data'][number] | GhTypes['pulls']['create']['response']['data'];

type TreeEntry = GhTypes['git']['createTree']['parameters']['tree'][number];

export type MergeMethod = NonNullable<GhTypes['pulls']['merge']['parameters']['merge_method']>;

/** squash first: it keeps the intermediate versions, e.g. of an image saved several times, out of the history */
const MERGE_METHOD_SETTINGS = {
    squash: 'allow_squash_merge',
    merge: 'allow_merge_commit',
    rebase: 'allow_rebase_merge'
} as const satisfies Record<MergeMethod, keyof GhRepo>;

const PR_PAGE_SIZE = 20;
const BLOB_MODE = { mode: '100644', type: 'blob' } as const;
const TREE_MODE = { mode: '040000', type: 'tree' } as const;

const WritePermission = new Set(['admin', 'write']);

/**
 * A github repository: its files, see `CmsBackend`, and its git features such as branches and pull requests.
 */
class Github extends CmsBackend {
    readonly capabilities: BackendCapabilities = {
        hasGit: true,
        savesWithShortcut: false,
        versionLocation: 'auf GitHub'
    };
    @observableRef accessor octokit: Octokit;

    branches = observable.array<Branch>([]);

    PRs = observable.array<PR>([]);

    @observableRef accessor repo: GhRepo | undefined;
    @observableRef accessor repositories:
        GhTypes['repos']['listForAuthenticatedUser']['response']['data'] | undefined;
    @observableRef accessor user: GhTypes['users']['getAuthenticated']['response']['data'] | undefined;
    @observableRef accessor permissions:
        GhTypes['repos']['getCollaboratorPermissionLevel']['response']['data'] | undefined;

    apiStates = observable.map<string, ApiState>([], { deep: false });

    constructor(accessToken: string, store: CmsStore) {
        super(store);
        this.octokit = new Octokit({ auth: accessToken });
    }

    @action
    load() {
        const before = this.repoKey;
        return this.fetchUser().then(() => {
            if (before !== this.repoKey) {
                return;
            }
            return Promise.all([
                this.fetchRepo(),
                this.fetchBranches(),
                this.fetchPRs(),
                this.fetchRepositories()
            ]).catch((err) => {
                if (/Bad credentials/.test(err.message)) {
                    this.store.clearAccessToken();
                }
            });
        });
    }

    /**
     * reset the current state of the store
     */
    @action
    reset() {
        super.reset();
        this.branches.clear();
        this.PRs.clear();
        this.repo = undefined;
        this.user = undefined;
        this.permissions = undefined;
        this.apiStates.clear();
    }

    @action
    fetchRepo() {
        const before = this.repoKey;
        return this.octokit.repos
            .get({ repo: this.store.repoName, owner: this.store.repoOwner, _: Date.now() })
            .catch((err) => {
                // github answers 404 for repositories without access, too
                if (err.status === 404) {
                    this.store.handleRepoNotFound(before);
                }
                throw err;
            })
            .then(
                action((res) => {
                    if (before !== this.repoKey) {
                        return;
                    }
                    this.repo = res.data;
                    return this.fetchPermissions();
                })
            );
    }

    @action
    fetchUser() {
        return this.octokit.users.getAuthenticated().then(
            action((res) => {
                if (res.status === 200) {
                    this.user = res.data;
                } else {
                    this.user = undefined;
                }
                return res.data;
            })
        );
    }

    @action
    fetchPermissions() {
        if (!this.user) {
            return Promise.resolve('none');
        }

        const before = this.repoKey;
        return this.octokit.repos
            .getCollaboratorPermissionLevel({
                repo: this.store.repoName,
                owner: this.store.repoOwner,
                username: this.user.login,
                _: Date.now()
            })
            .then(
                action((res) => {
                    if (before !== this.repoKey) {
                        return 'none';
                    }
                    if (res.status === 200) {
                        this.permissions = res.data;
                    }
                    return res.data.permission;
                })
            );
    }

    @computed
    get repoKey() {
        return `${this.store.repoOwner}/${this.store.repoName}`;
    }

    @computed
    get canWrite() {
        return WritePermission.has(this.permissions?.permission || 'none');
    }

    @computed
    get defaultBranchName() {
        if (!this.repo) {
            return undefined;
        }
        return this.repo.default_branch;
    }

    /** the merge methods allowed in the repository, a method is offered when its setting is unknown */
    @computed
    get mergeMethods(): MergeMethod[] {
        const methods = Object.keys(MERGE_METHOD_SETTINGS) as MergeMethod[];
        return methods.filter((method) => this.repo?.[MERGE_METHOD_SETTINGS[method]] !== false);
    }

    @computed
    get defaultBranch() {
        if (!this.repo) {
            return undefined;
        }
        return this.branches.find((ref) => ref.name === this.defaultBranchName);
    }

    @action
    fetchBranches() {
        return this.octokit.repos
            .listBranches({ repo: this.store.repoName, owner: this.store.repoOwner, _: Date.now() })
            .then(
                action((res) => {
                    const branches = res.data.map((br) => new Branch(br, this));
                    this.branches.replace(branches);
                })
            );
    }

    @action
    fetchRepositories(max: number = 20) {
        return this.octokit.repos
            .listForAuthenticatedUser({ _: Date.now(), type: 'all', per_page: max, sort: 'pushed' })
            .then(
                action((res) => {
                    if (res.status === 200) {
                        this.repositories = res.data;
                    }
                })
            );
    }

    @action
    fetchPRs(page?: number) {
        const before = this.repoKey;
        return this.octokit.pulls
            .list({
                repo: this.store.repoName,
                owner: this.store.repoOwner,
                state: 'open',
                per_page: PR_PAGE_SIZE,
                sort: 'created',
                direction: 'desc',
                page: page ?? 1,
                _: Date.now() // disable cache
            })
            .then(
                action((res) => {
                    if (before !== this.repoKey) {
                        return;
                    }
                    const prs = res.data.map((pr) => new PR(pr, this));
                    const newPRs = new Set(prs.map((pr) => pr.number));
                    this.PRs.replace([...this.PRs.filter((pr) => !newPRs.has(pr.number)), ...prs]);
                })
            );
    }

    @action
    fetchPrState(number: number) {
        const before = this.repoKey;
        return this.octokit.pulls
            .get({
                repo: this.store.repoName,
                owner: this.store.repoOwner,
                pull_number: number,
                _: Date.now() // disable cache
            })
            .then(
                action((res) => {
                    if (before !== this.repoKey) {
                        return;
                    }
                    return res.data;
                })
            );
    }

    @computed
    get nextBranchName() {
        const now = new Date().toISOString().replace('T', '--').replaceAll(':', '-').slice(0, 17);
        return `cms/update-${now}`;
    }

    @action
    saveFileInNewBranchAndCreatePr(file: FileModel, newBranch: string, skipCreatePr?: boolean) {
        return file.withApiState(() =>
            this.createNewBranch(newBranch)
                .then(async () => {
                    await this.createOrUpdateFile(file.path, file.content, newBranch, file.sha);
                    if (!skipCreatePr) {
                        await this.createPR(newBranch, newBranch);
                    }
                    // the changes are saved in the new branch, they are no unsaved changes of this branch
                    file.reset();
                    this.store.triggerNavigateToFile(newBranch, file.path);
                    return true;
                })
                .catch(() => {
                    return this.deleteBranch(newBranch)
                        .then(() => false)
                        .catch(() => {
                            console.warn('Failed to delete branch', newBranch);
                            return false;
                        });
                })
        );
    }

    @action
    rebaseBranch(branch: string, to: string) {
        // octokit has no "rebase" action, so do a merge
        return this.octokit.repos
            .merge({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                base: to,
                head: branch,
                commit_message: `Merge ${branch} into ${to}`
            })
            .then(
                action((res) => {
                    const newBranch = new Branch({ name: branch, commit: res.data }, this);
                    this._addBranchEntry(newBranch);
                    newBranch.sync();
                    if (newBranch.PR) {
                        newBranch.PR.sync();
                    }
                    return res.data;
                })
            )
            .catch((err) => {
                console.error('Error merging branch', err);
                return err;
            });
    }

    /**
     * Merges the PR with the first allowed merge method, unless a method is given.
     * When the merge fails, the error is shown with the PR, to choose another method.
     */
    @action
    mergePR(prNumber: number, method: MergeMethod = this.mergeMethods[0] ?? 'squash') {
        const pr = this.PRs.find((pr) => pr.number === prNumber);
        const branchName = pr?.branchName;
        pr?.setMergeError(undefined);
        this.octokit.pulls
            .merge({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                pull_number: prNumber,
                merge_method: method,
                commit_title: `CMS: Merge #${prNumber}`
            })
            .then(
                action((res) => {
                    const pr = this.store.findPr(prNumber);
                    if (pr) {
                        pr.setMerged(true);
                        pr.sync();
                    }
                    const bName = pr?.branchName || branchName;
                    if (res.data.merged && bName) {
                        this.deleteBranch(bName);
                    }
                })
            )
            .catch((err) => {
                console.error('Error merging PR', prNumber, err);
                this.store.findPr(prNumber)?.setMergeError({ method, message: err.message });
            });
    }

    @action
    closeAndDeletePr(prNumber: number) {
        const pr = this.PRs.find((p) => p.number === prNumber);
        if (!pr) {
            return;
        }
        this.closePr(prNumber).then(() => {
            this.deleteBranch(pr.branchName).catch(() => {
                console.warn('Failed to delete branch', pr.branchName);
            });
        });
    }

    @action
    deleteBranch(name: string) {
        return this.octokit.git
            .deleteRef({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                ref: `heads/${name}`
            })
            .then(
                action(() => {
                    const current = this.branches.find((b) => b.name === name);
                    if (current) {
                        this.branches.remove(current);
                    }
                    if (this.defaultBranchName) {
                        this.store.setBranch(this.defaultBranchName);
                    }
                })
            );
    }

    @action
    closePr(prNumber: number) {
        return this.octokit.pulls
            .update({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                pull_number: prNumber,
                state: 'closed'
            })
            .then(
                action(() => {
                    const current = this.PRs.find((b) => b.number === prNumber);
                    if (current) {
                        this.PRs.remove(current);
                    }
                })
            );
    }

    @action
    updatePr(prNumber: number, data: Partial<{ title: string; body: string; state: 'open' | 'closed' }>) {
        const patch = { ...data };
        (Object.keys(patch) as ('title' | 'body' | 'state')[]).forEach((key) => {
            if (data[key] === undefined) {
                delete data[key];
            }
        });
        if (Object.keys(patch).length === 0) {
            return Promise.resolve();
        }
        return this.octokit.pulls
            .update({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                pull_number: prNumber,
                ...patch
            })
            .then((res) => {
                const pr = this.store.findPr(prNumber);
                if (pr && res.data) {
                    pr.update(res.data);
                }
            })
            .catch((err) => {
                console.warn('Error updating PR', patch, err);
            });
    }

    @action
    createNewBranch(name: string) {
        if (!this.defaultBranch) {
            return Promise.resolve();
        }

        return this.octokit.git
            .createRef({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                ref: `refs/heads/${name}`,
                sha: this.defaultBranch.sha
            })
            .then(
                action((res) => {
                    const newBranch = new Branch(
                        {
                            name: name,
                            commit: {
                                sha: res.data.object.sha,
                                url: res.data.object.url
                            }
                        },
                        this
                    );
                    this._addBranchEntry(newBranch);
                    return newBranch;
                })
            );
    }

    @action
    createPR(branch: string, title: string, body?: string) {
        if (!this.defaultBranchName) {
            return Promise.resolve();
        }
        return this.octokit.pulls
            .create({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                title: title,
                head: branch,
                base: this.defaultBranchName, // or whatever base branch
                body: body
            })
            .then((res) => {
                const pr = new PR(res.data, this);
                this._addPr(pr);
                return pr;
            });
    }

    @action
    fetchBranchStatus(from: Branch, to?: Branch) {
        const toBranch = to?.sha || this.defaultBranch?.name;
        if (!toBranch) {
            return Promise.resolve();
        }
        return this.octokit.repos
            .compareCommitsWithBasehead({
                basehead: `${toBranch}...${from.name}`,
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                _: Date.now() // disable cache
            })
            .then((res) => res.data);
    }

    @action
    _addBranchEntry(branch: Branch) {
        const current = this.branches.find((b) => b.name === branch.name);
        if (current) {
            this.branches.remove(current);
        }
        this.branches.push(branch);
    }

    @action
    _addPr(pr: PR) {
        const current = this.PRs.find((b) => b.number === pr.number);
        if (current) {
            this.PRs.remove(current);
        }
        this.PRs.push(pr);
    }

    protected handleBranchChanged(branch: string) {
        this.store.findBranch(branch)?.sync();
    }

    protected readDirectory(branch: string, path: string) {
        return this.getContent(branch, path).then(({ data }) => (Array.isArray(data) ? data : []));
    }

    protected readEntry(branch: string, path: string): Promise<ReadResult> {
        return this.getContent(branch, path).then(async ({ data }) => {
            if (Array.isArray(data)) {
                return { type: 'dir', entries: data };
            }
            if (data.type !== 'file' || !('content' in data)) {
                throw new Error(`${path} is no file`);
            }
            const props = FileStub.ValidateProps(data);
            if (!props) {
                throw new Error(`Invalid file data of ${path}`);
            }
            // files larger than 1 MB are delivered without content
            const content =
                data.encoding === 'none' ? await this.fetchBlob(props.sha) : base64ToBytes(data.content);
            return { type: 'file', props, content };
        });
    }

    protected writeFile(
        branch: string,
        path: string,
        content: Uint8Array<ArrayBuffer>,
        sha?: string,
        commitMessage?: string
    ) {
        return convertToBase64(content)
            .then((base64Content) => {
                return this.octokit.repos.createOrUpdateFileContents({
                    owner: this.store.repoOwner,
                    repo: this.store.repoName,
                    path: path, // File path in repo
                    message: commitMessage || (sha ? `Update: ${path}` : `Create ${path}`),
                    content: base64Content,
                    branch: branch,
                    sha: sha
                });
            })
            .then((res) => {
                const props = FileStub.ValidateProps(res.data.content);
                return props && { props, created: res.status === 201 };
            });
    }

    protected removeFile(file: FileModel | FileStub | BinFile) {
        return this.octokit.repos
            .deleteFile({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                message: `Delete ${file.path}`,
                path: file.path,
                sha: file.sha,
                branch: file.branch
            })
            .then(() => undefined);
    }

    protected writeMove(entry: FileEntry, newPath: string) {
        // the contents api does not tell the mode, executable files and symlinks become regular files
        const { mode, type } = entry.type === 'dir' ? TREE_MODE : BLOB_MODE;
        return this.commitTree(entry.branch, `Move ${entry.path} to ${newPath}`, [
            { path: entry.path, mode, type, sha: null },
            { path: newPath, mode, type, sha: entry.sha }
        ]);
    }

    protected writeChanges(branch: string, message: string, changes: FileChange[]) {
        return Promise.all(changes.map((change) => this.toTreeEntry(change))).then((treeEntries) =>
            this.commitTree(branch, message, treeEntries)
        );
    }

    protected rootDirProps(branch: string) {
        return {
            path: '/',
            git_url: null,
            html_url: `https://github.com/${this.store.repoOwner}/${this.store.repoName}/tree/${branch}`,
            name: '/',
            sha: this.store.findBranch(branch)?.sha || '',
            url: `https://api.github.com/repos/${this.store.repoOwner}/${this.store.repoName}/contents?ref=${branch}`
        };
    }

    private getContent(branch: string, path: string) {
        return this.octokit.repos.getContent({
            owner: this.store.repoOwner,
            repo: this.store.repoName,
            path: path,
            ref: branch,
            _: Date.now() // disable cache
        });
    }

    private fetchBlob(sha: string) {
        return this.octokit.git
            .getBlob({
                owner: this.store.repoOwner,
                repo: this.store.repoName,
                file_sha: sha,
                mediaType: { format: 'raw' },
                _: Date.now() // disable cache
            })
            .then((res) => res.data as any as Uint8Array<ArrayBuffer>);
    }

    private async toTreeEntry(change: FileChange): Promise<TreeEntry> {
        if (change.content === null) {
            return { path: change.path, ...BLOB_MODE, sha: null };
        }
        const binContent =
            typeof change.content === 'string' ? new TextEncoder().encode(change.content) : change.content;
        const { data: blob } = await this.octokit.git.createBlob({
            owner: this.store.repoOwner,
            repo: this.store.repoName,
            content: await convertToBase64(binContent),
            encoding: 'base64'
        });
        return { path: change.path, ...BLOB_MODE, sha: blob.sha };
    }

    /**
     * Applies the changes to the tree of the branch in a single commit, with the git data api.
     * See https://docs.github.com/en/rest/git/trees#create-a-tree
     */
    private async commitTree(branch: string, message: string, changes: TreeEntry[]) {
        const repo = { owner: this.store.repoOwner, repo: this.store.repoName };
        const ref = `heads/${branch}`;

        const { data: head } = await this.octokit.git.getRef({
            ...repo,
            ref,
            // a cached head is not the parent of the new commit when the branch was saved within a minute
            _: Date.now() // disable cache
        });
        const { data: headCommit } = await this.octokit.git.getCommit({
            ...repo,
            commit_sha: head.object.sha
        });
        const { data: tree } = await this.octokit.git.createTree({
            ...repo,
            base_tree: headCommit.tree.sha,
            tree: changes
        });
        const { data: commit } = await this.octokit.git.createCommit({
            ...repo,
            message,
            tree: tree.sha,
            parents: [head.object.sha]
        });
        // fails when the branch changed in the meantime, the changes are not applied then
        await this.octokit.git.updateRef({ ...repo, ref, sha: commit.sha });
    }
}

export default Github;
