import { mdiPlusCircleOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import TextInput from '@tdev-components/shared/TextInput';
import { useStore } from '@tdev-hooks/useStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    listId: string;
    type: string;
}

const CreateActivity = observer((props: Props) => {
    const { listId, type } = props;
    const activityStore = useStore('activityStore');
    const [name, setName] = React.useState('');
    const [isCreating, setIsCreating] = React.useState(false);
    const trimmedName = name.trim();

    const handleCreate = () => {
        if (!trimmedName || isCreating) {
            return;
        }
        setIsCreating(true);
        activityStore
            .create(listId, type, trimmedName)
            .then(() => setName(''))
            .catch((error) => console.warn('Error creating activity', error))
            .finally(() => setIsCreating(false));
    };

    return (
        <div className={clsx(styles.createActivity)}>
            <TextInput
                value={name}
                onChange={setName}
                onEnter={handleCreate}
                placeholder="Name der neuen Aktivität"
                noAutoFocus
            />
            <Button
                text="Erstellen"
                icon={mdiPlusCircleOutline}
                iconSide="left"
                color="primary"
                spin={isCreating}
                disabled={!trimmedName || isCreating}
                onClick={handleCreate}
            />
        </div>
    );
});

export default CreateActivity;
