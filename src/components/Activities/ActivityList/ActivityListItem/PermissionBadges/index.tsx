import { mdiAccountCircleOutline, mdiAccountSupervisorCircle } from '@mdi/js';
import Icon from '@mdi/react';
import { AccessColor, AccessIcon } from '@tdev-components/PermissionsPanel/AccessBadge';
import { AccessNames } from '@tdev-components/PermissionsPanel/AccessSelector';
import type Activity from '@tdev-models/Activity';
import type GroupPermission from '@tdev-models/GroupPermission';
import type UserPermission from '@tdev-models/UserPermission';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import styles from './styles.module.scss';

interface BadgeProps {
    permission: GroupPermission | UserPermission;
    name: string;
    icon: string;
}

const PermissionBadge = observer((props: BadgeProps) => {
    const { permission, name, icon } = props;
    return (
        <span
            className={clsx('badge', 'badge--secondary', styles.badge)}
            title={`${name}: ${AccessNames[permission.access]}`}
        >
            <Icon path={icon} size={0.6} />
            {name}
            <Icon path={AccessIcon(permission.access)} size={0.6} color={AccessColor(permission.access)} />
        </span>
    );
});

interface Props {
    activity: Activity;
}

/** The groups and people a manager gave access to, scrolling when they do not fit into the row. */
const PermissionBadges = observer((props: Props) => {
    const { setGroupPermissions, setUserPermissions } = props.activity;
    return (
        <div className={clsx(styles.badges)}>
            {setGroupPermissions.map((permission) => (
                <PermissionBadge
                    key={permission.id}
                    permission={permission}
                    name={permission.group?.name ?? 'Gruppe'}
                    icon={mdiAccountSupervisorCircle}
                />
            ))}
            {setUserPermissions.map((permission) => (
                <PermissionBadge
                    key={permission.id}
                    permission={permission}
                    name={permission.user?.nameShort ?? 'Person'}
                    icon={mdiAccountCircleOutline}
                />
            ))}
        </div>
    );
});

export default PermissionBadges;
