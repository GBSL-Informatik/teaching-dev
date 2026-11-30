import BrowserOnly from '@docusaurus/BrowserOnly';
import Link from '@docusaurus/Link';
import { Redirect, useHistory, useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import Loader from '@tdev-components/Loader';
import CodeBlock from '@theme/CodeBlock';
import Layout from '@theme/Layout';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { useCmsStore } from '../hooks/useCmsStore';
import { useGithubAccess } from '../hooks/useGithubAccess';
import { CMS_ROOT } from '../models/cmsLocation';
import { consumeGithubLoginState } from '../models/githubLogin';
import styles from './styles.module.scss';

function HomepageHeader() {
    const { siteConfig } = useDocusaurusContext();
    return (
        <header className={clsx('hero hero--primary', styles.heroBanner)}>
            <div className="container">
                <h1 className="hero__title">{siteConfig.title}</h1>
                <p className="hero__subtitle">{siteConfig.tagline}</p>
            </div>
        </header>
    );
}

const GhCallback = observer(() => {
    const cmsStore = useCmsStore();
    const access = useGithubAccess();
    const location = useLocation();
    const history = useHistory();
    const callbackUrl = useBaseUrl('/gh-callback');
    const loginUrl = useBaseUrl('/gh-login');
    const params = new URLSearchParams(location.search);
    const code = params.get('code');
    const state = params.get('state');
    React.useEffect(() => {
        if (!code) {
            return;
        }
        if (consumeGithubLoginState(state)) {
            cmsStore.fetchAccessToken(code);
        }
        history.replace(callbackUrl);
    }, [history]);

    if (!code) {
        if (access === 'access') {
            return <Redirect to={CMS_ROOT} />;
        }
        return <Redirect to={loginUrl} />;
    }

    return (
        <Layout>
            <HomepageHeader />
            <main>
                <CodeBlock className="language-json">
                    {JSON.stringify({ code, accessToken: code }, null, 2)}
                </CodeBlock>
                <Link to="/cms">CMS</Link>
            </main>
        </Layout>
    );
});

/**
 * The page depends on the `code` in the url, which is unknown when the page is rendered at build time:
 * it is rendered in the browser only, otherwise hydrating it fails.
 */
const GhCallbackPage = () => {
    return <BrowserOnly fallback={<Loader />}>{() => <GhCallback />}</BrowserOnly>;
};

export default GhCallbackPage;
