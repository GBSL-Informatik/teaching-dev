import { mdiEmoticonSad } from '@mdi/js';
import Icon from '@mdi/react';
import Loader from '@tdev-components/Loader';
import type { ActivityUnavailability } from '@tdev-stores/ActivityStore';
import clsx from 'clsx';
import styles from './styles.module.scss';

export type State = ActivityUnavailability | 'loading' | 'loggedOut' | 'noAccess' | 'unknownType';

const MESSAGES: Record<Exclude<State, 'loading' | 'unknownType'>, string> = {
    loggedOut: 'Melde dich an, um Aktivitäten zu sehen.',
    notFound: 'Diese Aktivität gibt es nicht, oder du hast keinen Zugriff darauf.',
    deleted: 'Diese Aktivität wurde gelöscht, oder du hast keinen Zugriff mehr darauf.',
    noAccess:
        'Du verwaltest diese Aktivität, hast aber keinen Zugriff auf ihren Inhalt. Über das Schloss kannst du dir Zugriff geben.',
    failed: 'Laden fehlgeschlagen. Versuche es später noch einmal.'
};

interface Props {
    state: State;
    /** The activity type, for `unknownType`. */
    type?: string;
}

/** Why an activity is not shown, see https://github.com/GBSL-Informatik/teaching-dev/issues/419 R12 */
const ActivityState = (props: Props) => {
    const { state, type } = props;
    if (state === 'loading') {
        return <Loader label="Aktivität laden..." />;
    }
    const message = state === 'unknownType' ? `Unbekannte Aktivität "${type}".` : MESSAGES[state];
    return (
        <div className={clsx('alert alert--warning', styles.state)} role="alert">
            <Icon path={mdiEmoticonSad} size={1} color="var(--ifm-color-warning)" />
            {message}
        </div>
    );
};

export default ActivityState;
