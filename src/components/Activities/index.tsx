import BrowserOnly from '@docusaurus/BrowserOnly';
import { matchPath, useLocation } from '@docusaurus/router';
import siteConfig from '@generated/docusaurus.config';
import Loader from '@tdev-components/Loader';
import Layout from '@theme/Layout';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import ActivityPage from './ActivityPage';
import ActivityState from './ActivityPage/ActivityState';
import styles from './styles.module.scss';

type PathParams = { activityId: string };
const PATHNAME_PATTERN = `${siteConfig.baseUrl}activities/:activityId`;

const WithRouteParams = observer(({ path }: { path: string }) => {
    const activityId = matchPath<PathParams>(path, PATHNAME_PATTERN)?.params.activityId;
    if (!activityId) {
        return <ActivityState state="notFound" />;
    }
    return <ActivityPage activityId={activityId} />;
});

const Activities = observer(() => {
    const location = useLocation();
    return (
        <Layout title="Aktivitäten">
            <div className={clsx(styles.wrapper)}>
                <div className={clsx(styles.activities)}>
                    <BrowserOnly fallback={<Loader />}>
                        {() => <WithRouteParams path={location.pathname} />}
                    </BrowserOnly>
                </div>
            </div>
        </Layout>
    );
});

export default Activities;
