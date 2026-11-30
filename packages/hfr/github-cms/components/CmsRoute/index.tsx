import { Redirect, useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Loader from '@tdev-components/Loader';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { useCmsStore } from '../../hooks/useCmsStore';
import { useGithubAccess } from '../../hooks/useGithubAccess';
import { useRequestedNavigation } from '../../hooks/useRequestedNavigation';
import { cmsUrl, isLocalLocation, parseCmsUrl } from '../../models/cmsLocation';

interface Props {
    children: React.ReactNode;
}

/**
 * Opens the location of the url `/cms/<owner>/<name>/<path>?ref=<branch>`:
 * - without a branch and a file, the last visited location is restored, see `VisitStore`
 * - the location is remembered before the logins, which return to `/cms`
 * - without a branch, the default branch of the repository is opened, with its readme when
 *   no file is requested
 * - `/cms/local/<path>` opens the site directory in dev mode, without a login
 */
const CmsRoute = observer(({ children }: Props) => {
    const cmsStore = useCmsStore();
    const userStore = useStore('userStore');
    const access = useGithubAccess();
    const { pathname, search } = useLocation();
    const loginUrl = useBaseUrl('/gh-login');
    const request = React.useMemo(() => parseCmsUrl(pathname, search), [pathname, search]);
    const { visits } = cmsStore;
    const restored = visits.isLoaded ? visits.restore(request) : undefined;
    const canOpen = visits.isLoaded && !restored;
    const defaultBranch = request ? cmsStore.defaultBranchOf(request.repo) : undefined;
    useRequestedNavigation();

    // runs before the redirect to the login is followed, so the request is remembered
    React.useEffect(() => {
        if (canOpen && request) {
            cmsStore.open(request);
        }
    }, [cmsStore, request, canOpen]);

    React.useEffect(() => {
        if (canOpen && request && !request.branch && !request.path && defaultBranch) {
            cmsStore.loadStartPath(request.repo);
        }
    }, [cmsStore, request, canOpen, defaultBranch]);

    if (!visits.isLoaded) {
        return <Loader label="Laden..." />;
    }
    if (restored) {
        return <Redirect to={cmsUrl(restored)} />;
    }
    if (request && isLocalLocation(request)) {
        return children;
    }
    if (access === 'no-token' || !userStore.current) {
        return <Redirect to={loginUrl} />;
    }
    if (access === 'loading' || !request) {
        return <Loader label="Laden..." />;
    }
    if (!request.branch) {
        const startLocation = cmsStore.startLocationOf(request);
        if (!startLocation) {
            return <Loader label="Repository laden..." />;
        }
        return <Redirect to={cmsUrl(startLocation)} />;
    }
    return children;
});

export default CmsRoute;
