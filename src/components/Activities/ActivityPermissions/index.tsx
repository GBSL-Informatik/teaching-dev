import { mdiShieldLockOutline } from '@mdi/js';
import DefinitionList from '@tdev-components/DefinitionList';
import Loader from '@tdev-components/Loader';
import { default as GroupAccessPanel } from '@tdev-components/PermissionsPanel/GroupPermission/AccessPanel';
import { default as UserAccessPanel } from '@tdev-components/PermissionsPanel/UserPermission/AccessPanel';
import Button from '@tdev-components/shared/Button';
import useIsMobileView from '@tdev-hooks/useIsMobileView';
import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import Popup from 'reactjs-popup';
import MemberPermissions from './MemberPermissions';
import SharedAccess from './SharedAccess';
import styles from './styles.module.scss';

interface Props {
    activity: Activity;
}

/**
 * Who has access to an activity. Managers set the group and user permissions of its root,
 * members see who else has access (D5 of #419).
 */
const ActivityPermissions = observer((props: Props) => {
    const { activity } = props;
    const { documentRoot } = activity;
    const activityStore = useStore('activityStore');
    const [isOpen, setIsOpen] = React.useState(false);
    const isMobileView = useIsMobileView(470);
    const documentRoots = React.useMemo(() => (documentRoot ? [documentRoot] : []), [documentRoot]);

    const handleOpen = () => {
        // members only receive changes of their own permissions live
        activityStore.loadPermissions(activity.id);
        setIsOpen(true);
    };

    return (
        <Popup
            trigger={
                <span>
                    <Button
                        icon={mdiShieldLockOutline}
                        title="Berechtigungen"
                        noOutline={isOpen}
                        color={isOpen ? 'primary' : 'secondary'}
                    />
                </span>
            }
            on="click"
            closeOnDocumentClick
            closeOnEscape
            position={['bottom right', 'bottom left', 'bottom center']}
            keepTooltipInside="#__docusaurus"
            modal={isMobileView}
            onOpen={handleOpen}
            onClose={() => setIsOpen(false)}
        >
            <div className={clsx(styles.wrapper, 'card')}>
                <div className={clsx('card__header', styles.header)}>
                    <h3>{activity.canManage ? 'Berechtigungen festlegen' : 'Wer hat Zugriff?'}</h3>
                </div>
                <div className={clsx('card__body', styles.body)}>
                    {documentRoot ? (
                        <DefinitionList className={clsx(styles.list)} small>
                            <dt>Inhalte anderer</dt>
                            <dd>
                                <SharedAccess activity={activity} />
                            </dd>
                            <dt>Gruppen</dt>
                            <dd>
                                {activity.canManage ? (
                                    <GroupAccessPanel documentRoots={documentRoots} />
                                ) : (
                                    <MemberPermissions documentRootId={activity.id} kind="group" />
                                )}
                            </dd>
                            <dt>Personen</dt>
                            <dd>
                                {activity.canManage ? (
                                    <UserAccessPanel documentRoots={documentRoots} />
                                ) : (
                                    <MemberPermissions documentRootId={activity.id} kind="user" />
                                )}
                            </dd>
                        </DefinitionList>
                    ) : (
                        <Loader />
                    )}
                </div>
            </div>
        </Popup>
    );
});

export default ActivityPermissions;
