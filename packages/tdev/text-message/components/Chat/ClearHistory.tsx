import { mdiChatRemove } from '@mdi/js';
import { Delete } from '@tdev-components/shared/Button/Delete';
import type Chat from '@tdev/text-message/models/Chat';
import { observer } from 'mobx-react-lite';

interface Props {
    chat: Chat;
}

const ClearHistory = observer((props: Props) => {
    return (
        <Delete
            onDelete={() => props.chat.clearHistory()}
            title="Alle Nachrichten löschen"
            text={''}
            confirmMessage="Alle Nachrichten löschen?"
            icon={mdiChatRemove}
        />
    );
});

export default ClearHistory;
