import isInternalUrl from '@docusaurus/isInternalUrl';
import Link from '@docusaurus/Link';
import { useLocation } from '@docusaurus/router';
import { ThemeClassNames } from '@docusaurus/theme-common';
import siteConfig from '@generated/docusaurus.config';
import routes from '@generated/routes';
import { mdiGithub, mdiInfinity, mdiMicrosoftVisualStudioCode } from '@mdi/js';
import Icon from '@mdi/react';
import { IS_DEV_SERVER_FS_AVAILABLE } from '@tdev-api/devServerFs';
import customFields from '@tdev-components/utils/customFields';
import { useStore } from '@tdev-hooks/useStore';
import { DEFAULT_CMS_URL } from '@tdev/siteConfig/defaults';
import type { EditThisPageOption } from '@tdev/siteConfig/siteConfig';
import type { Props } from '@theme/EditThisPage';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { type ReactNode } from 'react';
import styles from './styles.module.scss';
const { organizationName, projectName } = siteConfig;
const { showEditThisPage, showEditThisPageOptions, editThisPageCmsUrl, editThisPageCmsNewTab } = customFields;
const DisplayBadgeFor = new Set<EditThisPageOption>(
    showEditThisPageOptions.length === 0 ? ['github', 'github-dev'] : showEditThisPageOptions
);
const GH_EDIT_URL = `https://github.com/${organizationName}/${projectName}/edit/main`;
const GH_DEV_EDIT_URL = `https://github.dev/${organizationName}/${projectName}/blob/main`;
const CMS_BASE_URL = editThisPageCmsUrl.replace(/\/+$/, '');
// used locally when the links point to the cms of another website
const DEFAULT_CMS_BASE_URL = DEFAULT_CMS_URL.replace(/\/+$/, '');
// the login state of this site is irrelevant for a cms hosted on another website
const IS_CMS_ON_THIS_SITE = isInternalUrl(CMS_BASE_URL);
// Docusaurus has no public api to check for a route.
const hasRoute = (path: string) => {
    const routePath = `${siteConfig.baseUrl.replace(/\/+$/, '')}${path}`;
    return routes.some((route) => route.path.replace(/\/+$/, '') === routePath);
};
// e.g. a dev-only cms has no route in production
const IS_CMS_AVAILABLE = !IS_CMS_ON_THIS_SITE || hasRoute(CMS_BASE_URL);
// in dev mode, the cms of this site edits the local files through the dev server, without git and login:
// e.g. a dev-only cms is used locally, while the links in production point to the cms of another website
const LOCAL_CMS_BASE_URL = IS_CMS_ON_THIS_SITE ? CMS_BASE_URL : DEFAULT_CMS_BASE_URL;
const IS_LOCAL_CMS = IS_DEV_SERVER_FS_AVAILABLE && hasRoute(LOCAL_CMS_BASE_URL);
const CMS_EDIT_URL = IS_LOCAL_CMS
    ? `${LOCAL_CMS_BASE_URL}/local`
    : `${CMS_BASE_URL}/${organizationName}/${projectName}`;
// without a target, Docusaurus opens external urls in a new tab and internal ones in the same tab
const CMS_LINK_TARGET = editThisPageCmsNewTab ? '_blank' : undefined;

const cmsLinkTitle = (isLoginRequired: boolean) => {
    if (IS_LOCAL_CMS) {
        return 'Die lokale Datei im tdev-CMS bearbeiten (Dev-Modus, ohne Git).';
    }
    if (isLoginRequired) {
        return 'Im tdev-CMS bearbeiten (Vorschau, Anmeldung erforderlich).';
    }
    return 'Im tdev-CMS bearbeiten (Vorschau).';
};

const EditThisPage = observer(({ editUrl }: Props): ReactNode => {
    const userStore = useStore('userStore');
    const location = useLocation();
    const search = new URLSearchParams(location.search);
    if (!editUrl || search.has('edit')) {
        return;
    }
    const isLoggedIn = !!userStore.current;
    const isCmsLoginRequired = IS_CMS_ON_THIS_SITE && !IS_LOCAL_CMS && !isLoggedIn;
    switch (showEditThisPage) {
        case 'always':
            break;
        case 'never':
            return null;
        case 'loggedIn':
            if (!isLoggedIn) {
                return null;
            }
            break;
        case 'teachers':
            if (!userStore.current?.hasElevatedAccess) {
                return null;
            }
            break;
        case 'admins':
            if (!userStore.current?.isAdmin) {
                return null;
            }
            break;
        default:
            console.warn(`Unknown value for showEditThisPage: ${showEditThisPage}`);
            return null;
    }
    return (
        <div className={clsx(styles.editThisPage)}>
            {DisplayBadgeFor.has('github') && (
                <Link
                    to={`${GH_EDIT_URL}${editUrl}`}
                    className={clsx(ThemeClassNames.common.editThisPage, styles.edit)}
                    title="Auf GitHub bearbeiten."
                >
                    <Icon path={mdiGithub} size={0.7} />
                    Github
                </Link>
            )}
            {DisplayBadgeFor.has('github-dev') && (
                <Link
                    to={`${GH_DEV_EDIT_URL}${editUrl}`}
                    className={clsx(ThemeClassNames.common.editThisPage, styles.edit)}
                    title="Auf GitHub.dev mit Web-VSCode bearbeiten."
                >
                    <Icon path={mdiMicrosoftVisualStudioCode} size={0.7} />
                    .dev
                </Link>
            )}
            {DisplayBadgeFor.has('cms') && IS_CMS_AVAILABLE && (
                <Link
                    to={`${CMS_EDIT_URL}${editUrl}`}
                    target={CMS_LINK_TARGET}
                    className={clsx(
                        ThemeClassNames.common.editThisPage,
                        styles.edit,
                        isCmsLoginRequired && styles.noUser
                    )}
                    title={cmsLinkTitle(isCmsLoginRequired)}
                >
                    <Icon path={mdiInfinity} size={0.7} className={clsx(styles.cms)} />
                    cms
                </Link>
            )}
        </div>
    );
});

export default EditThisPage;
