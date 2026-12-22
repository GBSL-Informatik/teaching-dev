import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import type StudentGroup from '@tdev-models/StudentGroup';
import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';

interface Props {
    group: StudentGroup;
    session: Session;
}

const GroupToggle = observer(({ group, session }: Props) => {
    const isShared = session.sharedGroupIds.has(group.id);
    const isBlocked = isShared && !group.canPresent;

    const handleClick = () => {
        if (!isShared || isBlocked) {
            void group.setCanPresent(true);
        }
        if (!isBlocked) {
            session.toggleSharing(group.id);
        }
    };
    const color = isShared ? 'green' : 'secondary';
    const title = isShared
        ? 'Freigabe beenden'
        : 'Leinwand freigeben und der Gruppe das Präsentieren erlauben';
    return (
        <Button
            text={group.name}
            size={SIZE_S}
            color={isBlocked ? 'orange' : color}
            title={isBlocked ? 'Präsentieren ist gesperrt. Klicke, um es wieder zu erlauben.' : title}
            onClick={handleClick}
        />
    );
});

export default GroupToggle;
