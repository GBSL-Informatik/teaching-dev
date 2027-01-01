import { mdiLock, mdiLockOpenVariantOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import type StudentGroup from '@tdev-models/StudentGroup';
import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import styles from './styles.module.scss';

interface Props {
    group: StudentGroup;
    session: Session;
}

/** Shares the screen with a group. Only a group that may present can draw, which outlasts the sharing. */
const GroupToggle = observer(({ group, session }: Props) => {
    const isShared = session.sharedGroups.includes(group);
    const { canPresent } = group;

    const handleShare = () => {
        if (!isShared) {
            void group.setCanPresent(true);
        }
        session.toggleSharing(group);
    };
    const handleLock = () => void group.setCanPresent(!canPresent);
    return (
        <span className={styles.group}>
            <Button
                text={group.name}
                size={SIZE_S}
                color={isShared ? 'green' : 'secondary'}
                title={
                    isShared
                        ? 'Freigabe beenden'
                        : 'Leinwand freigeben, der Gruppe Zugriff geben und das Präsentieren erlauben'
                }
                onClick={handleShare}
            />
            {isShared && (
                <Button
                    icon={canPresent ? mdiLockOpenVariantOutline : mdiLock}
                    size={SIZE_S}
                    color={canPresent ? 'secondary' : 'red'}
                    title={
                        canPresent
                            ? 'Präsentieren für die Gruppe sperren, z.B. für eine Prüfung'
                            : 'Präsentieren ist gesperrt: wieder erlauben'
                    }
                    onClick={handleLock}
                />
            )}
        </span>
    );
});

export default GroupToggle;
