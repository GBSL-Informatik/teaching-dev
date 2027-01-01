import Alert from '@tdev-components/shared/Alert';
import { observer } from 'mobx-react-lite';
import type LiveChannel from '../../../streaming/LiveChannel';
import styles from './styles.module.scss';

interface Props {
    channel: LiveChannel;
}

/** Why the screen of this page does not show the drawings of others. */
const ScreenStatus = observer(({ channel }: Props) => {
    if (channel.hasScreenFailed) {
        return (
            <Alert type="danger" role="status" className={styles.message}>
                Die Leinwand konnte nicht geöffnet werden.
            </Alert>
        );
    }
    if (channel.isScreenOpen && !channel.isJoined) {
        return (
            <Alert type="warning" role="status" className={styles.message}>
                Keine Verbindung: Die Leinwand zeigt erst wieder Neues, wenn du verbunden bist.
            </Alert>
        );
    }
    return null;
});

export default ScreenStatus;
