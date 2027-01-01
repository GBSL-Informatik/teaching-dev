import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import ActivityAccess from '../../ActivityAccess';
import ActivityPermissions from '../../ActivityPermissions';
import DeleteActivity from '../../DeleteActivity';
import RenameActivity from '../../RenameActivity';
import styles from './styles.module.scss';

interface Props {
    activity: Activity;
}

const ActivityHeader = observer((props: Props) => {
    const { activity } = props;
    return (
        <div className={clsx(styles.header)}>
            <h2 className={clsx(styles.name)}>{activity.name}</h2>
            <div className={clsx(styles.actions)}>
                {activity.canManage && <RenameActivity activity={activity} />}
                {activity.canManage ? (
                    <ActivityPermissions activity={activity} />
                ) : (
                    <ActivityAccess activity={activity} />
                )}
                {activity.canManage && <DeleteActivity activity={activity} />}
            </div>
        </div>
    );
});

export default ActivityHeader;
