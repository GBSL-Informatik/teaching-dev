export const DEV_SERVER_FS_PLUGIN_NAME = 'dev-server-fs';

/** the route of the dev server, independent of the site's `baseUrl` */
export const DEV_SERVER_FS_ROUTE = '/__tdev/fs';

/**
 * Required on every request: a custom header makes browsers send a CORS preflight for
 * cross-origin requests, which the dev server never allows.
 */
export const DEV_SERVER_FS_HEADER = 'x-tdev-dev-fs';

/** an entry of a directory, as listed by `GET /list?path=…` */
export interface DevServerFsEntry {
    name: string;
    /** relative to the site directory, without a leading slash, e.g. `docs/intro.md` */
    path: string;
    type: 'file' | 'dir';
    /** in bytes, 0 for directories */
    size: number;
    /** the git blob sha of a file, empty for directories */
    sha: string;
}

/** the body of `POST /move` */
export interface DevServerFsMove {
    from: string;
    to: string;
}

/** receives the events of `GET /watch` */
export interface DevServerFsWatchListener {
    /** the changes are watched from now on, changes made before (e.g. while disconnected) may be missed */
    onReady: () => void;
    /** the changed files and directories, see `DevServerFsChange` */
    onChange: (paths: string[]) => void;
}

/** the data of a `change` event of `GET /watch` */
export interface DevServerFsChange {
    /** relative to the site directory, without a leading slash */
    paths: string[];
}
