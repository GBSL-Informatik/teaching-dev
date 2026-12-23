import { useHistory } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { mdiPlusCircleOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import { v4 as uuidv4 } from 'uuid';
import { TURTLE_PATH } from '../../../route';
import PageList from './PageList';
import styles from './styles.module.scss';

interface Props {
    /** Whether the url contains an id that cannot belong to a turtle page, e.g. from an incomplete link. */
    hasInvalidId: boolean;
}

/** Shown without a valid id in the url: lists the opened pages, and teachers create new ones. */
const Overview = observer(({ hasInvalidId }: Props) => {
    const userStore = useStore('userStore');
    const history = useHistory();
    const basePath = useBaseUrl(TURTLE_PATH);

    if (!userStore.current) {
        return (
            <div className="alert alert--info" role="alert">
                Melde dich an, um deine Turtle-Seiten zu sehen, oder öffne den Link der Lehrperson.
            </div>
        );
    }
    const handleCreate = () => history.push(`${basePath}${uuidv4()}`);
    return (
        <>
            <h1>Turtle-Seiten</h1>
            {hasInvalidId && (
                <div className="alert alert--warning" role="alert">
                    Diese Turtle-Seite gibt es nicht. Prüfe, ob der Link vollständig ist.
                </div>
            )}
            <p>
                Eine Turtle-Seite besteht aus einer Leinwand und einem Editor. Alle, die denselben Link
                öffnen, schreiben dort ihr eigenes Programm.
            </p>
            {userStore.current.hasElevatedAccess && (
                <Button
                    text="Neue Turtle-Seite"
                    icon={mdiPlusCircleOutline}
                    iconSide="left"
                    color="primary"
                    onClick={handleCreate}
                />
            )}
            <h2 className={styles.listTitle}>Meine Turtle-Seiten</h2>
            <PageList />
        </>
    );
});

export default Overview;
