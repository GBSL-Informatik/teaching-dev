import { useStore } from '@tdev-hooks/useStore';
import type Room from '@tdev-models/Room';
import { observer } from 'mobx-react-lite';
import React from 'react';
import RoomHeader from './RoomHeader';
import RoomState from './RoomState';

interface Props {
    roomId: string;
}

const RoomPage = observer((props: Props) => {
    const { roomId } = props;
    const roomStore = useStore('roomStore');
    const socketStore = useStore('socketStore');
    const sessionStore = useStore('sessionStore');

    // after a reconnect, join again and load what was missed (R16 of #419)
    React.useEffect(() => {
        if (!sessionStore.isLoggedIn || !socketStore.isLive) {
            return;
        }
        roomStore.load(roomId);
        socketStore.joinRoom(roomId);
        return () => socketStore.leaveRoom(roomId);
    }, [roomId, sessionStore.isLoggedIn, socketStore.socketId]);

    if (!sessionStore.isLoggedIn) {
        return <RoomState state="loggedOut" />;
    }
    const room = roomStore.find(roomId);
    if (!room) {
        return <RoomState state={roomStore.unavailable.get(roomId) ?? 'loading'} />;
    }
    return (
        <>
            <RoomHeader room={room} />
            <RoomContent room={room} />
        </>
    );
});

const RoomContent = observer(({ room }: { room: Room }) => {
    const { roomType } = room;
    if (!roomType) {
        return <RoomState state="unknownType" type={room.type} />;
    }
    return <roomType.Content room={room} />;
});

export default RoomPage;
