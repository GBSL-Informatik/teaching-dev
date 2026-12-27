import { useStore } from '@tdev-hooks/useStore';
import { ApiState } from '@tdev-stores/iStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import ActivityState from '../ActivityPage/ActivityState';
import ActivityListItem from './ActivityListItem';
import CreateActivity from './CreateActivity';
import styles from './styles.module.scss';

interface Props {
    /** Chosen by the page: the activities of one list belong together. */
    id: string;
    /** The registered activity type of new activities, e.g. 'simple_chat'. */
    type: string;
}

const ActivityList = observer((props: Props) => {
    const { id, type } = props;
    const activityStore = useStore('activityStore');
    const socketStore = useStore('socketStore');
    const sessionStore = useStore('sessionStore');
    const userStore = useStore('userStore');
    const activityType = activityStore.activityType(type);
    const canCreate = !!userStore.current?.hasElevatedAccess && !userStore.isUserSwitched;

    React.useEffect(() => {
        if (!sessionStore.isLoggedIn || !socketStore.isLive) {
            return;
        }
        activityStore.loadList(id);
    }, [id, sessionStore.isLoggedIn, socketStore.socketId]);

    if (!activityType) {
        return <ActivityState state="unknownType" type={type} />;
    }
    if (!sessionStore.isLoggedIn) {
        return <ActivityState state="loggedOut" />;
    }
    const activities = activityStore.activitiesOfList(id);
    const listState = activityStore.apiStateFor(`list-${id}`);
    if (activities.length === 0 && listState === ApiState.SYNCING) {
        return <ActivityState state="loading" />;
    }
    if (activities.length === 0 && listState === ApiState.ERROR) {
        return <ActivityState state="failed" />;
    }
    return (
        <div className={clsx('card', styles.activityList)}>
            <div className={clsx('card__header', styles.header)}>
                <h3>{activityType.name}</h3>
                {canCreate && <CreateActivity listId={id} type={type} />}
            </div>
            <div className={clsx('card__body', styles.body)}>
                {activities.length === 0 && <span className={styles.empty}>Keine Aktivitäten</span>}
                {activities.map((activity) => (
                    <ActivityListItem key={activity.id} activity={activity} />
                ))}
            </div>
        </div>
    );
});

export default ActivityList;
