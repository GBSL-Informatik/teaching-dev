import { mdiSend } from '@mdi/js';
import Button from '@tdev-components/shared/Button';
import TextInput from '@tdev-components/shared/TextInput';
import type Chat from '@tdev/text-message/models/Chat';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import styles from './styles.module.scss';

interface Props {
    chat: Chat;
}

const NewMessage = observer((props: Props) => {
    const { chat } = props;
    const [text, setText] = React.useState('');

    const handleSend = () => {
        chat.send(text).then((sent) => {
            if (sent) {
                setText('');
            }
        });
    };

    return (
        <div className={clsx(styles.message)}>
            <TextInput
                onChange={setText}
                value={text}
                placeholder={chat.canWrite ? 'Neue Nachricht' : 'Keine Schreibrechte'}
                readOnly={!chat.canWrite}
                onEnter={handleSend}
                className={clsx(styles.input)}
            />
            <Button
                icon={mdiSend}
                onClick={handleSend}
                className={clsx(styles.button)}
                size={1.1}
                disabled={!chat.canWrite || text.trim() === ''}
            />
        </div>
    );
});

export default NewMessage;
