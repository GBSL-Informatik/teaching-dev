import PermissionsPanel from '@tdev-components/PermissionsPanel';
import { Delete } from '@tdev-components/shared/Button/Delete';
import type Room from '@tdev-models/Room';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import RenameRoom from '../RenameRoom';
import styles from './styles.module.scss';

export const DELETE_ROOM_MESSAGE = 'Raum mit allen Dokumenten aller Personen löschen?';

interface Props {
    room: Room;
}

const RoomHeader = observer((props: Props) => {
    const { room } = props;
    return (
        <div className={clsx(styles.header)}>
            <h2 className={clsx(styles.name)}>{room.name}</h2>
            {room.canManage && (
                <div className={clsx(styles.actions)}>
                    <RenameRoom room={room} />
                    <PermissionsPanel documentRootId={room.id} />
                    <Delete
                        onDelete={() => room.destroy()}
                        text={null}
                        confirmMessage={DELETE_ROOM_MESSAGE}
                    />
                </div>
            )}
        </div>
    );
});

export default RoomHeader;
