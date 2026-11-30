import { matchPath } from '@docusaurus/router';
import siteConfig from '@generated/docusaurus.config';

/** the repository of this website, opened when no other repository was visited */
export const SITE_REPOSITORY = `${siteConfig.organizationName}/${siteConfig.projectName}`;

/** the site directory, edited through the dev server, see `LocalBackend` */
export const LOCAL_REPOSITORY = 'local';
/** the only branch of the local repository: changes are written to the working directory */
export const LOCAL_BRANCH = 'local';
/** the dev server provides the files of the site directory only in dev mode (`yarn start`) */
export const IS_LOCAL_CMS_AVAILABLE = process.env.NODE_ENV === 'development';

/**
 * A location in the cms, as in the url `/cms/<owner>/<name>/<path>?ref=<branch>`,
 * or `/cms/local/<path>` for the site directory in dev mode.
 */
export interface CmsLocation {
    /** `owner/name` of the repository, or `LOCAL_REPOSITORY` */
    repo: string;
    /** the default branch of the repository, when not set */
    branch?: string;
    /** the file or directory, `''` for the root directory */
    path: string;
}

interface RouteParams {
    owner: string;
    name: string;
    0?: string;
}

const trimSlashes = (path: string) => path.replace(/(^\/+|\/+$)/g, '');

export const isLocalLocation = (location: CmsLocation) => location.repo === LOCAL_REPOSITORY;

/**
 * The location of a cms url, `null` for `/cms` without a repository.
 */
export const parseCmsUrl = (pathname: string, search: string): CmsLocation | null => {
    const localMatch = IS_LOCAL_CMS_AVAILABLE && matchLocalPath(pathname);
    if (localMatch) {
        return { repo: LOCAL_REPOSITORY, branch: LOCAL_BRANCH, path: decodedPath(localMatch.params[0]) };
    }
    const match =
        matchPath<RouteParams>(pathname, '/cms/:owner/:name/*') ??
        matchPath<RouteParams>(pathname, '/cms/:owner/:name');
    if (!match) {
        return null;
    }
    const { owner, name, 0: path } = match.params;
    return {
        repo: `${owner}/${name}`,
        branch: new URLSearchParams(search).get('ref') || undefined,
        path: decodedPath(path)
    };
};

export const cmsUrl = ({ repo, branch, path }: CmsLocation) => {
    const encodedPath = path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
    const pathname = encodedPath ? `/cms/${repo}/${encodedPath}` : `/cms/${repo}`;
    if (repo === LOCAL_REPOSITORY || !branch) {
        return pathname;
    }
    return `${pathname}?ref=${encodeURIComponent(branch)}`;
};

const matchLocalPath = (pathname: string) =>
    matchPath<{ 0?: string }>(pathname, '/cms/local/*') ??
    matchPath<{ 0?: string }>(pathname, { path: '/cms/local', exact: true });

const decodedPath = (path: string | undefined) => decodeURIComponent(trimSlashes(path ?? ''));
