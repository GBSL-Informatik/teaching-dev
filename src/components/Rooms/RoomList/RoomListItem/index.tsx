import { mdiLocationEnter } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Delete } from '@tdev-components/shared/Button/Delete';
import type Room from '@tdev-models/Room';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { DELETE_ROOM_MESSAGE } from '../../RoomPage/RoomHeader';
import styles from './styles.module.scss';

interface Props {
    room: Room;
}

const RoomListItem = observer((props: Props) => {
    const { room } = props;
    return (
        <div className={clsx(styles.room)}>
            <span className={clsx(styles.name)}>{room.name}</span>
            <Button text="Beitreten" color="blue" href={room.href} icon={mdiLocationEnter} iconSide="left" />
            {room.canManage && (
                <Delete onDelete={() => room.destroy()} text={null} confirmMessage={DELETE_ROOM_MESSAGE} />
            )}
        </div>
    );
});

export default RoomListItem;
