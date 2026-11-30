import {
    deleteFile,
    DevServerFsError,
    listDirectory,
    moveEntry,
    readFileWithSha,
    writeFile,
    type DevServerFsEntry
} from '@tdev-api/devServerFs';
import BinFile from './BinFile';
import CmsBackend, {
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
 */
class LocalBackend extends CmsBackend {
    get canWrite() {
        return true;
    }

    get repoKey() {
        return LOCAL_REPOSITORY;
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
}

export default LocalBackend;
