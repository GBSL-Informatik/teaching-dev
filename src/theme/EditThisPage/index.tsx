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
// the login state of this site is irrelevant for a cms hosted on another website
const IS_CMS_ON_THIS_SITE = isInternalUrl(CMS_BASE_URL);
// e.g. a dev-only cms has no route in production. Docusaurus has no public api to check for a route;
// dynamic routes are added without the `baseUrl` (see `plugin-dynamic-routes`), other routes with it.
const CMS_ROUTE_PATHS = new Set([CMS_BASE_URL, `${siteConfig.baseUrl.replace(/\/+$/, '')}${CMS_BASE_URL}`]);
const IS_CMS_AVAILABLE =
    !IS_CMS_ON_THIS_SITE || routes.some((route) => CMS_ROUTE_PATHS.has(route.path.replace(/\/+$/, '')));
// in dev mode, the cms of this site edits the local files through the dev server, without git and login
const IS_LOCAL_CMS = IS_CMS_ON_THIS_SITE && IS_DEV_SERVER_FS_AVAILABLE;
const CMS_EDIT_URL = IS_LOCAL_CMS
    ? `${CMS_BASE_URL}/local`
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
