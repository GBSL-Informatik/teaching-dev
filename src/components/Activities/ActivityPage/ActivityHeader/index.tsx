import PermissionsPanel from '@tdev-components/PermissionsPanel';
import { Delete } from '@tdev-components/shared/Button/Delete';
import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import RenameActivity from '../RenameActivity';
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
            {activity.canManage && (
                <div className={clsx(styles.actions)}>
                    <RenameActivity activity={activity} />
                    <PermissionsPanel documentRootId={activity.id} />
                    <Delete
                        onDelete={() => activity.destroy()}
                        text={null}
                        confirmMessage={DELETE_ACTIVITY_MESSAGE}
                    />
                </div>
            )}
        </div>
    );
});

export default ActivityHeader;
