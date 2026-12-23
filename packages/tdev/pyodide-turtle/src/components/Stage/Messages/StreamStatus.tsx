import Alert, { type AlertType } from '@tdev-components/shared/Alert';
import { observer } from 'mobx-react-lite';
import type StreamSender from '../../../streaming/StreamSender';
import styles from './styles.module.scss';

interface Props {
    sender: StreamSender;
}

interface Status {
    type: AlertType;
    text: string;
}

const statusOf = ({ problem, receivers }: StreamSender): Status => {
    if (problem === 'not-received') {
        return {
            type: 'warning',
            text: 'Keine freigegebene Leinwand empfängt deine Zeichnung. Starte das Programm neu, sobald eine freigegeben ist.'
        };
    }
    if (problem === 'too-fast') {
        return {
            type: 'danger',
            text: 'Dein Programm zeichnet zu viel auf einmal und wird nicht weiter übertragen.'
        };
    }
    if (receivers > 0) {
        return {
            type: 'success',
            text: `Sichtbar auf ${receivers} ${receivers === 1 ? 'Leinwand' : 'Leinwänden'}`
        };
    }
    return { type: 'info', text: 'Wird ab dem nächsten Programmstart übertragen' };
};

/** Whether the shared screens show the own drawing, and why not. */
const StreamStatus = observer(({ sender }: Props) => {
    const { type, text } = statusOf(sender);
    return (
        <Alert type={type} role="status" className={styles.message}>
            {text}
        </Alert>
    );
});

export default StreamStatus;
