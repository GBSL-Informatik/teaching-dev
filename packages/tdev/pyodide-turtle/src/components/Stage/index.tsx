import RequestFullscreen from '@tdev-components/shared/RequestFullscreen';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { useStore } from '@tdev-hooks/useStore';
import type Activity from '@tdev-models/Activity';
import { useExtensionStore } from '@tdev/pyodide-code/hooks/useExtensionStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useEffect, useId } from 'react';
import turtleExtension from '../../../client';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import Legend from './Legend';
import Messages from './Messages';
import ScreenControls from './ScreenControls';
import ShowSwitch from './ShowSwitch';
import styles from './styles.module.scss';

interface Props {
    activity: Activity;
}

/** The turtle screen of a turtle activity: always visible, and in fullscreen as large as the display allows. */
const Stage = observer(({ activity }: Props) => {
    const store = useExtensionStore(turtleExtension);
    const viewStore = useStore('viewStore');
    const sessionStore = useStore('sessionStore');
    const elementId = useId();
    const isFullscreen = viewStore.isFullscreenTarget(elementId);
    // Created by openSession(), so the first render shows no canvas.
    const session = store.sessions.get(activity.id);

    useEffect(() => store.openSession(activity), [store, activity]);

    if (!session) {
        return null;
    }
    const { screen } = session;
    const isOnline = sessionStore.apiMode === 'api';

    return (
        <div id={elementId} className={clsx(styles.stage, isFullscreen && styles.fullscreen)}>
            <div className={styles.toolbar}>
                <Actions screen={screen} />
                <RequestFullscreen targetId={elementId} size={SIZE_S} />
                {isOnline && <ShowSwitch session={session} />}
                {isOnline && <ScreenControls session={session} />}
            </div>
            <div className={styles.screen}>
                <div className={styles.canvas}>
                    <TurtleCanvas screen={screen} fill={isFullscreen} />
                </div>
                <Legend session={session} />
            </div>
            <Messages session={session} />
        </div>
    );
});

export default Stage;
