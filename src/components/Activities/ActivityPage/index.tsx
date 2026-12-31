import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import { observer } from 'mobx-react-lite';
import React from 'react';
import ActivityState from '../ActivityState';
import ActivityHeader from './ActivityHeader';

interface Props {
    activityId: string;
}

const ActivityPage = observer((props: Props) => {
    const { activityId } = props;
    const activityStore = useStore('activityStore');
    const socketStore = useStore('socketStore');
    const sessionStore = useStore('sessionStore');
    const activity = activityStore.find(activityId);

    // `socketId`: after a reconnect, load what was missed and join again (R16 of #419)
    React.useEffect(() => {
        if (sessionStore.isLoggedIn) {
            activityStore.load(activityId);
        }
    }, [activityId, sessionStore.isLoggedIn, socketStore.socketId]);

    // `activity`: a new instance arrives over the socket when a user gets access (again) while the page is open
    React.useEffect(() => {
        if (!activity) {
            return;
        }
        activity.loadContent();
        socketStore.joinRoom(activity.id);
        return () => socketStore.leaveRoom(activity.id);
    }, [activity, socketStore.socketId]);

    if (!sessionStore.isLoggedIn) {
        return <ActivityState state="loggedOut" />;
    }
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
    if (!activity.isContentLoaded) {
        return <ActivityState state="loading" />;
    }
    return <activityType.Content activity={activity} />;
});

export default ActivityPage;
