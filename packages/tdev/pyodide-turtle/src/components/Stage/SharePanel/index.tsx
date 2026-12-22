import { mdiShareVariant, mdiShareVariantOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { useStore } from '@tdev-hooks/useStore';
import { observer } from 'mobx-react-lite';
import { useState } from 'react';
import type Session from '../../../models/Session';
import ScreenControls from '../ScreenControls';
import GroupToggle from './GroupToggle';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/** Lets teachers choose whose drawings their screen shows. Not a popup: it would be hidden in fullscreen. */
const SharePanel = observer(({ session }: Props) => {
    const userStore = useStore('userStore');
    const studentGroupStore = useStore('studentGroupStore');
    const [isOpen, setIsOpen] = useState(false);
    const { current } = userStore;
    if (!current?.hasElevatedAccess) {
        return null;
    }
    const isShared = session.sharedGroupIds.size > 0;
    // Admins see all groups, but only present in those they are a member of.
    const groups = studentGroupStore.managedStudentGroups.filter((group) => group.userIds.has(current.id));

    const handleToggle = () => setIsOpen(!isOpen);
    return (
        <>
            <Button
                text={isShared ? 'Freigegeben' : 'Freigeben'}
                icon={isShared ? mdiShareVariant : mdiShareVariantOutline}
                iconSide="left"
                size={SIZE_S}
                color={isShared ? 'green' : 'secondary'}
                active={isOpen}
                title="Auswählen, welche Gruppen auf dieser Leinwand zeichnen dürfen"
                onClick={handleToggle}
            />
            <ScreenControls session={session} />
            {isShared && !session.isReceiving && (
                <span className={styles.warning} role="status">
                    Keine Verbindung: Zeichnungen kommen nicht an
                </span>
            )}
            {isOpen && (
                <div className={styles.groups}>
                    {groups.map((group) => (
                        <GroupToggle key={group.id} group={group} session={session} />
                    ))}
                    {groups.length === 0 && 'Du leitest keine Unterrichtsgruppe.'}
                </div>
            )}
        </>
    );
});

export default SharePanel;
