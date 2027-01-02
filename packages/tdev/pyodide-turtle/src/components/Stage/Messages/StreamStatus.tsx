import Alert, { type AlertType } from '@tdev-components/shared/Alert';
import { observer } from 'mobx-react-lite';
import type Session from '../../../models/Session';
import type { EndReason } from '../../../streaming/StreamSender';
import styles from './styles.module.scss';

interface Props {
    session: Session;
}

interface Status {
    type: AlertType;
    text: string;
}

const END_STATUS: Record<EndReason, Status> = {
    removed: { type: 'info', text: 'Deine Zeichnung wurde von der Leinwand entfernt.' },
    rejected: {
        type: 'danger',
        text: 'Deine Zeichnung konnte nicht übertragen werden und wird nicht mehr gezeigt.'
    },
    'too-much': { type: 'danger', text: 'Dein Programm zeichnet zu viel und wird nicht mehr gezeigt.' }
};

const statusOf = ({ sender, channel, showStatus }: Session): Status | undefined => {
    if (!sender.isShowing) {
        return sender.endReason && END_STATUS[sender.endReason];
    }
    const { otherScreens } = channel;
    switch (showStatus) {
        case 'offline':
            return {
                type: 'warning',
                text: 'Keine Verbindung: Deine Zeichnung erscheint wieder, sobald du verbunden bist.'
            };
        case 'no-screen':
        case 'no-other-screen':
            return {
                type: 'info',
                text: 'Keine Leinwand offen: Deine Zeichnung erscheint, sobald eine geöffnet wird.'
            };
        case 'no-drawing':
            return { type: 'info', text: 'Starte dein Programm, um es auf der Leinwand zu zeigen.' };
        case 'visible':
            return {
                type: 'success',
                text: `Sichtbar auf ${otherScreens} ${otherScreens === 1 ? 'Leinwand' : 'Leinwänden'}`
            };
        case 'read-only':
        case 'ready':
            // only while not showing
            return undefined;
    }
};

/** Whether the open screens show the own drawing, and why not. */
const StreamStatus = observer(({ session }: Props) => {
    const status = statusOf(session);
    if (!status) {
        return null;
    }
    return (
        <Alert type={status.type} role="status" className={styles.message}>
            {status.text}
        </Alert>
    );
});

export default StreamStatus;
