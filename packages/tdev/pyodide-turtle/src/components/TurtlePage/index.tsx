import BrowserOnly from '@docusaurus/BrowserOnly';
import { matchPath, useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import Loader from '@tdev-components/Loader';
import Layout from '@theme/Layout';
import { validate as isUuid } from 'uuid';
import { TURTLE_PATH } from '../../../route';
import Workspace from '../Workspace';
import NewWorkspace from './NewWorkspace';
import styles from './styles.module.scss';

const RoutedWorkspace = () => {
    const { pathname } = useLocation();
    const pattern = `${useBaseUrl(TURTLE_PATH)}:id`;
    const id = matchPath<{ id: string }>(pathname, pattern)?.params.id;
    if (!id || !isUuid(id)) {
        return <NewWorkspace />;
    }
    return <Workspace key={id} id={id} />;
};

/** The page `/pyodide-turtle/:id`: an editor with a turtle screen, see `route.ts`. */
const TurtlePage = () => {
    return (
        <Layout title="Turtle">
            <main className={styles.page}>
                <BrowserOnly fallback={<Loader />}>{() => <RoutedWorkspace />}</BrowserOnly>
            </main>
        </Layout>
    );
};

export default TurtlePage;
