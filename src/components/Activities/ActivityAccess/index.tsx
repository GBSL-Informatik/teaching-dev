import { Access } from '@tdev-api/document';
import AccessBadge from '@tdev-components/PermissionsPanel/AccessBadge';
import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import { observer } from 'mobx-react-lite';

const ACCESS_TITLE: Partial<Record<Access, string>> = {
    [Access.RO_DocumentRoot]: 'Du hast Leserechte',
    [Access.RW_DocumentRoot]: 'Du hast Lese- und Schreibrechte'
};

interface Props {
    activity: Activity;
}

/** The own access of a member, RO or RW: members do not set the permissions of an activity. */
const ActivityAccess = observer((props: Props) => {
    const { access } = props.activity;
    const userStore = useStore('userStore');
    // the api answers the access of the logged in user, not of the viewed one
    if (userStore.isUserSwitched) {
        return null;
    }
    if (!access || !ACCESS_TITLE[access]) {
        return null;
    }
    return (
        <span title={ACCESS_TITLE[access]}>
            <AccessBadge access={access} />
        </span>
    );
});

export default ActivityAccess;
