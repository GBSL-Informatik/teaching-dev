import type { default as TextMessageModel } from '@tdev/text-message/models/TextMessage';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import styles from './styles.module.scss';

interface Props {
    message: TextMessageModel;
}

const TextMessage = observer((props: Props) => {
    const { message } = props;
    return (
        <div
            className={clsx('alert', message.isAuthor ? 'alert--primary' : 'alert--info', styles.message)}
            role="alert"
        >
            <div className={clsx(styles.content)}>{message.text}</div>
            <small>
                <span
                    className={clsx('badge badge--secondary')}
                    title={message.createdAt.toISOString().replace('T', ' ').replace('Z', '')}
                >
                    {message.sentToday
                        ? message.createdAt?.toLocaleTimeString().slice(0, -3)
                        : message.createdAt?.toLocaleString()}
                </span>
                <span className={clsx('badge badge--primary')}>
                    {message.author?.nameShort || message.authorId}
                </span>
            </small>
        </div>
    );
});

export default TextMessage;
