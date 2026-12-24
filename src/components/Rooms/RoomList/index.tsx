import { useStore } from '@tdev-hooks/useStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import RoomState from '../RoomPage/RoomState';
import CreateRoom from './CreateRoom';
import RoomListItem from './RoomListItem';
import styles from './styles.module.scss';

interface Props {
    /** Chosen by the page: the rooms of one list belong together. */
    id: string;
    /** The registered room type of new rooms, e.g. 'simple_chat'. */
    type: string;
}

const RoomList = observer((props: Props) => {
    const { id, type } = props;
    const roomStore = useStore('roomStore');
    const socketStore = useStore('socketStore');
    const sessionStore = useStore('sessionStore');
    const userStore = useStore('userStore');
    const roomType = roomStore.roomType(type);
    const canCreate = !!userStore.current?.hasElevatedAccess && !userStore.isUserSwitched;

    React.useEffect(() => {
        if (!sessionStore.isLoggedIn) {
            return;
        }
        roomStore.loadList(id);
    }, [id, sessionStore.isLoggedIn, socketStore.socketId]);

    if (!roomType) {
        return <RoomState state="unknownType" type={type} />;
    }
    if (!sessionStore.isLoggedIn) {
        return <RoomState state="loggedOut" />;
    }
    const rooms = roomStore.roomsOfList(id);
    return (
        <div className={clsx('card', styles.roomList)}>
            <div className={clsx('card__header', styles.header)}>
                <h3>{roomType.name}</h3>
                {canCreate && <CreateRoom listId={id} type={type} />}
            </div>
            <div className={clsx('card__body', styles.body)}>
                {rooms.length === 0 && <span className={styles.empty}>Keine Räume</span>}
                {rooms.map((room) => (
                    <RoomListItem key={room.id} room={room} />
                ))}
            </div>
        </div>
    );
});

export default RoomList;
