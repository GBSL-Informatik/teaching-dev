import { mdiAccountCircleOutline, mdiAccountSupervisorCircle } from '@mdi/js';
import Icon from '@mdi/react';
import Loader from '@tdev-components/Loader';
import AccessBadge from '@tdev-components/PermissionsPanel/AccessBadge';
import { useStore } from '@tdev-hooks/useStore';
import { RWAccess } from '@tdev-models/helpers/accessPolicy';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import styles from './styles.module.scss';

interface Props {
    documentRootId: string;
    kind: 'group' | 'user';
}

/** The groups or people with access, read-only: members do not receive permissions with access None. */
const MemberPermissions = observer((props: Props) => {
    const { documentRootId, kind } = props;
    const permissionStore = useStore('permissionStore');
    const entries =
        kind === 'group'
            ? permissionStore.groupPermissionsByDocumentRoot(documentRootId).map((p) => ({
                  id: p.id,
                  name: p.group?.name ?? 'Gruppe',
                  access: p.access
              }))
            : permissionStore.userPermissionsByDocumentRoot(documentRootId).map((p) => ({
                  id: p.id,
                  name: p.user?.nameShort ?? 'Person',
                  access: p.access
              }));
    if (!permissionStore.hasLoadedPermissions(documentRootId)) {
        return <Loader size={0.8} />;
    }
    if (entries.length === 0) {
        return <span className={clsx(styles.hint)}>Keine</span>;
    }
    return (
        <ul className={clsx(styles.members)}>
            {entries.map((entry) => (
                <li key={entry.id} className={clsx(styles.member)}>
                    <Icon
                        path={kind === 'group' ? mdiAccountSupervisorCircle : mdiAccountCircleOutline}
                        size={0.8}
                    />
                    <span className={clsx(styles.name)}>{entry.name}</span>
                    <span title={RWAccess.has(entry.access) ? 'Lesen und schreiben' : 'Lesen'}>
                        <AccessBadge access={entry.access} />
                    </span>
                </li>
            ))}
        </ul>
    );
});

export default MemberPermissions;
