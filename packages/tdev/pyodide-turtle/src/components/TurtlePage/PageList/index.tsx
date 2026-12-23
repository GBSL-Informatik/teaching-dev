import Loader from '@tdev-components/Loader';
import { orderBy } from 'es-toolkit/array';
import { observer } from 'mobx-react-lite';
import { useTurtlePagesRoot } from '../../../hooks/useTurtlePagesRoot';
import TurtlePage from '../../../models/TurtlePage';
import PageEntry from './PageEntry';
import styles from './styles.module.scss';

/** The turtle pages the viewed user has opened, the newest first. */
const PageList = observer(() => {
    const pagesRoot = useTurtlePagesRoot();
    if (!pagesRoot.isLoaded) {
        return <Loader />;
    }
    if (pagesRoot.isDummy) {
        return (
            <div className="alert alert--warning" role="alert">
                Die Turtle-Seiten konnten nicht geladen werden.
            </div>
        );
    }
    const pages = pagesRoot.documents.filter((document) => document instanceof TurtlePage);
    if (pages.length === 0) {
        return <p>Noch keine Turtle-Seiten geöffnet.</p>;
    }
    return (
        <ul className={styles.pages}>
            {orderBy(pages, ['createdAt'], ['desc']).map((page) => (
                <PageEntry key={page.id} page={page} />
            ))}
        </ul>
    );
});

export default PageList;
