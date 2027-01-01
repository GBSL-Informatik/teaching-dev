import type Session from '../../../models/Session';
import ScreenStatus from './ScreenStatus';
import StreamStatus from './StreamStatus';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

/** Below the canvas, so that a new message does not move the drawing. */
const Messages = ({ session }: Props) => {
    return (
        <div className={styles.messages}>
            <StreamStatus session={session} />
            <ScreenStatus channel={session.channel} />
        </div>
    );
};

export default Messages;
