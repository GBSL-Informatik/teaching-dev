import type Chat from '@tdev/text-message/models/Chat';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import TextMessage from '../../TextMessage';
import styles from './styles.module.scss';

interface Props {
    chat: Chat;
    maxHeight?: string;
}

const Conversation = observer((props: Props) => {
    const { chat, maxHeight } = props;
    const ref = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => {
        ref.current?.scrollTo({ behavior: 'smooth', top: ref.current.scrollHeight });
    }, [chat.messages.length]);
    if (!chat.canRead) {
        return null;
    }
    return (
        <div className={clsx(styles.conversation)} style={{ maxHeight }} ref={ref}>
            {chat.messages.map((message) => (
                <TextMessage key={message.id} message={message} />
            ))}
        </div>
    );
});

export default Conversation;
