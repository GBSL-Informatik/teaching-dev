import RequestFullscreen from '@tdev-components/shared/RequestFullscreen';
import { SIZE_S } from '@tdev-components/shared/iconSizes';
import { useStore } from '@tdev-hooks/useStore';
import { useExtensionStore } from '@tdev/pyodide-code/hooks/useExtensionStore';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import { useEffect, useId } from 'react';
import turtleExtension from '../../../client';
import Actions from '../Actions';
import TurtleCanvas from '../TurtleCanvas';
import styles from './styles.module.scss';

interface Props {
    id: string;
}

/** The turtle screen of a turtle page: always visible, and in fullscreen as large as the display allows. */
const Stage = observer(({ id }: Props) => {
    const store = useExtensionStore(turtleExtension);
    const viewStore = useStore('viewStore');
    const elementId = useId();
    const isFullscreen = viewStore.isFullscreenTarget(elementId);
    // Created by place(), so the first render shows no canvas.
    const screen = store.screens.get(id);

    useEffect(() => store.place(id, false), [store, id]);

    return (
        <div id={elementId} className={clsx(styles.stage, isFullscreen && styles.fullscreen)}>
            <div className={styles.toolbar}>
                {screen && <Actions screen={screen} />}
                <RequestFullscreen targetId={elementId} size={SIZE_S} />
            </div>
            {screen && (
                <div className={styles.canvas}>
                    <TurtleCanvas screen={screen} fill={isFullscreen} />
                </div>
            )}
        </div>
    );
});

export default Stage;
