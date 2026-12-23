import Alert from '@tdev-components/shared/Alert';
import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import StreamStatus from './StreamStatus';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/** Below the canvas, so that a new message does not move the drawing. */
const Messages = observer(({ session }: Props) => {
    const hasFailed = session.subscription === 'failed';
    if (!session.isStreaming && !hasFailed) {
        return null;
    }
    return (
        <div className={styles.messages}>
            {session.isStreaming && <StreamStatus sender={session.sender} />}
            {hasFailed && (
                <Alert type="danger" role="status" className={styles.message}>
                    Keine Verbindung: Zeichnungen kommen nicht an
                </Alert>
            )}
        </div>
    );
});

export default Messages;
