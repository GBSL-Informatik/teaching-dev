import { Access } from '@tdev-api/document';
import PermissionsPanel from '@tdev-components/PermissionsPanel';
import { useDocumentRoot } from '@tdev-hooks/useDocumentRoot';
import { useStore } from '@tdev-hooks/useStore';
import Chat from '@tdev/text-message/models/Chat';
import { ModelMeta } from '@tdev/text-message/models/TextMessage/ModelMeta';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import ChatView from '../Chat';
import styles from './styles.module.scss';

interface Props {
    id: string;
    name: string;
    maxHeight?: string;
}

const META = new ModelMeta({});
/** Everyone reads all messages of a chat in a page, and writes their own. */
const ACCESS = { sharedAccess: Access.RO_DocumentRoot };

/** A chat in a page. For chats that teachers create and delete at runtime, use the activity `simple_chat`. */
const SimpleChat = observer((props: Props) => {
    const { id, name, maxHeight } = props;
    const documentStore = useStore('documentStore');
    useDocumentRoot(id, META, false, ACCESS);
    const chat = React.useMemo(() => new Chat(id, documentStore), [id, documentStore]);

    const header = (
        <h3 className={clsx(styles.name)}>
            {name}
            <PermissionsPanel documentRootId={id} />
        </h3>
    );
    return <ChatView chat={chat} maxHeight={maxHeight} header={header} />;
});

export default SimpleChat;
