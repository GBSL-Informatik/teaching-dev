import type Chat from '@tdev/text-message/models/Chat';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import Conversation from './Conversation';
import NewMessage from './NewMessage';
import styles from './styles.module.scss';

interface Props {
    chat: Chat;
    maxHeight?: string;
    /** e.g. the name and the actions of the chat */
    header?: React.ReactNode;
}

const ChatView = observer((props: Props) => {
    const { chat, maxHeight, header } = props;
    return (
        <div className={clsx(styles.chat)}>
            {header}
            <Conversation chat={chat} maxHeight={maxHeight} />
            <NewMessage chat={chat} />
        </div>
    );
});

export default ChatView;
