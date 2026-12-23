import Link from '@docusaurus/Link';
import { mdiPencilOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Delete } from '@tdev-components/shared/Button/Delete';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import { TURTLE_PATH } from '../../../../route';
import type TurtlePage from '../../../models/TurtlePage';
import RenamePage from './RenamePage';
import styles from './styles.module.scss';

interface Props {
    page: TurtlePage;
}

const PageEntry = observer(({ page }: Props) => {
    const documentStore = useStore('documentStore');
    const [isRenaming, setIsRenaming] = useState(false);

    if (isRenaming) {
        return (
            <li className={styles.page}>
                <RenamePage page={page} onClose={() => setIsRenaming(false)} />
            </li>
        );
    }
    return (
        <li className={styles.page}>
            <Link to={`${TURTLE_PATH}${page.pageId}`} className={styles.title}>
                {page.title}
            </Link>
            {page.canEdit && (
                <>
                    <Button
                        icon={mdiPencilOutline}
                        size={SIZE_S}
                        title="Umbenennen"
                        onClick={() => setIsRenaming(true)}
                    />
                    <Delete
                        text=""
                        size={SIZE_S}
                        title="Aus der Liste entfernen, das Programm bleibt gespeichert"
                        confirmMessage="Entfernen?"
                        onDelete={() => documentStore.apiDelete(page)}
                    />
                </>
            )}
        </li>
    );
});

export default PageEntry;
