import { Access } from '@tdev-api/document';
import AccessBadge from '@tdev-components/PermissionsPanel/AccessBadge';
import type Activity from '@tdev-models/Activity';
import { asDocumentRootAccess } from '@tdev-models/helpers/accessPolicy';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import styles from './styles.module.scss';

const SHARED_ACCESS_TEXT: Partial<Record<Access, string>> = {
    [Access.None_DocumentRoot]: 'Mitglieder sehen nur ihre eigenen Inhalte.',
    [Access.RO_DocumentRoot]: 'Mitglieder sehen die Inhalte anderer.',
    [Access.RW_DocumentRoot]: 'Mitglieder sehen und bearbeiten die Inhalte anderer.'
};

interface Props {
    activity: Activity;
}

/** What members may do with the content of others: set by the activity type (R8 of #419), not per activity. */
const SharedAccess = observer((props: Props) => {
    const { activity } = props;
    const sharedAccess = asDocumentRootAccess(
        activity.documentRoot?.sharedAccess ?? Access.None_DocumentRoot
    );
    return (
        <div className={clsx(styles.sharedAccess)}>
            <AccessBadge access={sharedAccess} />
            <span>
                {SHARED_ACCESS_TEXT[sharedAccess]}
                {activity.activityType && (
                    <small className={clsx(styles.hint)}>
                        {' '}
                        Festgelegt durch «{activity.activityType.name}».
                    </small>
                )}
            </span>
        </div>
    );
});

export default SharedAccess;
