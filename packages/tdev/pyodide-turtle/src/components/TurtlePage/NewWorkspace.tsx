import { useHistory } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { mdiPlusCircleOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import { v4 as uuidv4 } from 'uuid';
import { TURTLE_PATH } from '../../../route';

/** Shown without a valid id in the url: teachers create a page and pass its link on to their students. */
const NewWorkspace = observer(() => {
    const userStore = useStore('userStore');
    const history = useHistory();
    const basePath = useBaseUrl(TURTLE_PATH);

    if (!userStore.current) {
        return (
            <div className="alert alert--info" role="alert">
                Melde dich an, um eine Turtle-Seite zu erstellen, oder öffne den Link der Lehrperson.
            </div>
        );
    }
    if (!userStore.current.hasElevatedAccess) {
        return (
            <div className="alert alert--warning" role="alert">
                Diese Turtle-Seite gibt es nicht. Öffne den Link, den du von der Lehrperson erhalten hast.
            </div>
        );
    }
    const handleCreate = () => history.push(`${basePath}${uuidv4()}`);
    return (
        <>
            <h1>Turtle-Seite</h1>
            <p>
                Eine Turtle-Seite besteht aus einer Leinwand und einem Editor. Alle, die denselben Link
                öffnen, schreiben dort ihr eigenes Programm.
            </p>
            <Button
                text="Neue Turtle-Seite"
                icon={mdiPlusCircleOutline}
                iconSide="left"
                color="primary"
                onClick={handleCreate}
            />
        </>
    );
});

export default NewWorkspace;
