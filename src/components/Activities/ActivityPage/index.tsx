import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import { observer } from 'mobx-react-lite';
import React from 'react';
import ActivityHeader from './ActivityHeader';
import ActivityState from './ActivityState';

interface Props {
    activityId: string;
}

const ActivityPage = observer((props: Props) => {
    const { activityId } = props;
    const activityStore = useStore('activityStore');
    const socketStore = useStore('socketStore');
    const sessionStore = useStore('sessionStore');

    // after a reconnect, join again and load what was missed (R16 of #419)
    React.useEffect(() => {
        if (!sessionStore.isLoggedIn || !socketStore.isLive) {
            return;
        }
        activityStore.load(activityId);
        socketStore.joinRoom(activityId);
        return () => socketStore.leaveRoom(activityId);
    }, [activityId, sessionStore.isLoggedIn, socketStore.socketId]);

    if (!sessionStore.isLoggedIn) {
        return <ActivityState state="loggedOut" />;
    }
    const activity = activityStore.find(activityId);
    if (!activity) {
        return <ActivityState state={activityStore.unavailable.get(activityId) ?? 'loading'} />;
    }
    return (
        <>
            <ActivityHeader activity={activity} />
            <ActivityContent activity={activity} />
        </>
    );
});

const ActivityContent = observer(({ activity }: { activity: Activity }) => {
    const { activityType } = activity;
    if (!activityType) {
        return <ActivityState state="unknownType" type={activity.type} />;
    }
    return <activityType.Content activity={activity} />;
});

export default ActivityPage;
