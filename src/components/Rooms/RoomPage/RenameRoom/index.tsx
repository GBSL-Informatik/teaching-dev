import { mdiCircleEditOutline, mdiCloseCircle, mdiContentSaveOutline } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import TextInput from '@tdev-components/shared/TextInput';
import type Room from '@tdev-models/Room';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    room: Room;
}

const RenameRoom = observer((props: Props) => {
    const { room } = props;
    const [draft, setDraft] = React.useState<string | null>(null);

    if (draft === null) {
        return (
            <Button
                icon={mdiCircleEditOutline}
                color="orange"
                title="Umbenennen"
                onClick={() => setDraft(room.name)}
            />
        );
    }

    const trimmedName = draft.trim();
    const canSave = !!trimmedName && trimmedName !== room.name;
    const handleCancel = () => setDraft(null);
    const handleSave = () => {
        if (!canSave) {
            return;
        }
        room.rename(trimmedName)
            .then(() => setDraft(null))
            .catch((error) => console.warn('Error renaming room', room.id, error));
    };

    return (
        <div className={clsx(styles.rename)}>
            <TextInput value={draft} onChange={setDraft} onEnter={handleSave} onEscape={handleCancel} />
            <Button
                icon={mdiContentSaveOutline}
                color="green"
                title="Speichern"
                disabled={!canSave}
                onClick={handleSave}
            />
            <Button icon={mdiCloseCircle} color="black" title="Abbrechen" onClick={handleCancel} />
        </div>
    );
});

export default RenameRoom;
