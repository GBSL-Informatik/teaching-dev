import { mdiAccountArrowRightOutline } from '@mdi/js';
import { Confirm } from '@tdev-components/shared/Button/Confirm';
import SelectInput from '@tdev-components/shared/SelectInput';
import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    activity: Activity;
}

/** Managers hand the activity over to a teacher or an admin. The previous owner keeps their own permission. */
const TransferOwnership = observer((props: Props) => {
    const { activity } = props;
    const userStore = useStore('userStore');
    const [ownerId, setOwnerId] = React.useState(activity.ownerId ?? '');
    const options = React.useMemo(
        () => userStore.elevatedUsers.map((user) => ({ value: user.id, label: user.name })),
        [userStore.elevatedUsers]
    );

    const handleTransfer = () => {
        activity
            .transferOwnership(ownerId)
            .catch((error) => console.warn('Error transferring activity', activity.id, error))
            // show the owner the api answered, also when it kept the previous one
            .finally(() => setOwnerId(activity.ownerId ?? ''));
    };

    return (
        <div className={clsx(styles.owner)}>
            <SelectInput options={options} value={ownerId} onChange={setOwnerId} />
            {ownerId !== activity.ownerId && (
                <Confirm
                    icon={mdiAccountArrowRightOutline}
                    color="orange"
                    title="Besitz übergeben"
                    confirmText="Übergeben?"
                    onConfirm={handleTransfer}
                />
            )}
        </div>
    );
});

export default TransferOwnership;
