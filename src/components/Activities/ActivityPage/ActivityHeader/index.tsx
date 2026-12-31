import { Delete } from '@tdev-components/shared/Button/Delete';
import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import ActivityAccess from '../../ActivityAccess';
import ActivityPermissions from '../../ActivityPermissions';
import RenameActivity from '../../RenameActivity';
import styles from './styles.module.scss';

export const DELETE_ACTIVITY_MESSAGE = 'Aktivität mit allen Dokumenten aller Personen löschen?';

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
                {activity.canManage && (
                    <Delete
                        onDelete={() => activity.destroy()}
                        text=""
                        title="Aktivität löschen"
                        confirmMessage={DELETE_ACTIVITY_MESSAGE}
                    />
                )}
            </div>
        </div>
    );
});

export default ActivityHeader;
