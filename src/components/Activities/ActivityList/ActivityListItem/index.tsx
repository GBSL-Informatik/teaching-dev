import { mdiLocationEnter } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { Delete } from '@tdev-components/shared/Button/Delete';
import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import ActivityAccess from '../../ActivityAccess';
import { DELETE_ACTIVITY_MESSAGE } from '../../ActivityPage/ActivityHeader';
import ActivityPermissions from '../../ActivityPermissions';
import RenameActivity from '../../RenameActivity';
import PermissionBadges from './PermissionBadges';
import styles from './styles.module.scss';

interface Props {
    activity: Activity;
}

const ActivityListItem = observer((props: Props) => {
    const { activity } = props;
    return (
        <div className={clsx(styles.activity)}>
            <span className={clsx(styles.name)}>{activity.name}</span>
            {activity.canManage ? (
                <PermissionBadges activity={activity} />
            ) : (
                <span className={clsx(styles.spacer)} />
            )}
            {activity.canManage && <RenameActivity activity={activity} />}
            {activity.canManage ? (
                <ActivityPermissions activity={activity} />
            ) : (
                <ActivityAccess activity={activity} />
            )}
            <Button
                text="Beitreten"
                title="Beitreten"
                textClassName={clsx(styles.joinText)}
                color="blue"
                href={activity.href}
                icon={mdiLocationEnter}
                iconSide="left"
            />
            {activity.canManage && (
                <Delete
                    onDelete={() => activity.destroy()}
                    text=""
                    title="Aktivität löschen"
                    confirmMessage={DELETE_ACTIVITY_MESSAGE}
                />
            )}
        </div>
    );
});

export default ActivityListItem;
