import { mdiClose, mdiContentSave } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import TextInput from '@tdev-components/shared/TextInput';
import { useState } from 'react';
import type TurtlePage from '../../../models/TurtlePage';

interface Props {
    page: TurtlePage;
    onClose: () => void;
}

const RenamePage = ({ page, onClose }: Props) => {
    const [name, setName] = useState(() => page.name);

    const handleSave = () => {
        page.rename(name);
        onClose();
    };
    return (
        <>
            <TextInput
                value={name}
                placeholder={page.title}
                onChange={setName}
                onEnter={handleSave}
                onEscape={onClose}
            />
            <Button icon={mdiClose} size={SIZE_S} title="Abbrechen" onClick={onClose} />
            <Button
                icon={mdiContentSave}
                size={SIZE_S}
                color="green"
                title="Name speichern"
                onClick={handleSave}
            />
        </>
    );
};

export default RenamePage;
