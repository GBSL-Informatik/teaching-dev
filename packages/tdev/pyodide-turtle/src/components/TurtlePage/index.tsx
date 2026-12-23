import BrowserOnly from '@docusaurus/BrowserOnly';
import Loader from '@tdev-components/Loader';
import Layout from '@theme/Layout';
import RoutedWorkspace from './RoutedWorkspace';
import styles from './styles.module.scss';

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
