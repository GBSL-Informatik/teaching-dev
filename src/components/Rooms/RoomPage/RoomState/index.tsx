import { mdiEmoticonSad } from '@mdi/js';
import Icon from '@mdi/react';
import Loader from '@tdev-components/Loader';
import type { RoomUnavailability } from '@tdev-stores/RoomStore';
import clsx from 'clsx';
import styles from './styles.module.scss';

export type State = RoomUnavailability | 'loading' | 'loggedOut' | 'unknownType';

const MESSAGES: Record<Exclude<State, 'loading' | 'unknownType'>, string> = {
    loggedOut: 'Melde dich an, um Räume zu sehen.',
    notFound: 'Diesen Raum gibt es nicht, oder du hast keinen Zugriff darauf.',
    deleted: 'Dieser Raum wurde gelöscht, oder du hast keinen Zugriff mehr darauf.',
    failed: 'Laden fehlgeschlagen. Versuche es später noch einmal.'
};

interface Props {
    state: State;
    /** The room type, for `unknownType`. */
    type?: string;
}

/** Why a room is not shown, see https://github.com/GBSL-Informatik/teaching-dev/issues/419 R12 */
const RoomState = (props: Props) => {
    const { state, type } = props;
    if (state === 'loading') {
        return <Loader label="Raum laden..." />;
    }
    const message = state === 'unknownType' ? `Unbekannter Raum-Typ "${type}".` : MESSAGES[state];
    return (
        <div className={clsx('alert alert--warning', styles.state)} role="alert">
            <Icon path={mdiEmoticonSad} size={1} color="var(--ifm-color-warning)" />
            {message}
        </div>
    );
};

export default RoomState;
