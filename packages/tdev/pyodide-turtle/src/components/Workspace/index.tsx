import type { ActivityContentProps } from '@tdev-models/ActivityType';
import Pyodide from '@tdev/pyodide-code/components/Pyodide';
import { observer } from 'mobx-react-lite';
import { EDITOR_PROPS } from '../../models/editorMeta';
import Stage from '../Stage';
import styles from './styles.module.scss';

/** The content of a turtle activity: every user saves their own program on the activity's document root. */
const Workspace = observer(({ activity }: ActivityContentProps) => {
    return (
        <div className={styles.workspace}>
            <Stage activity={activity} />
            <div className={styles.editor}>
                <Pyodide id={activity.id} {...EDITOR_PROPS} />
            </div>
        </div>
    );
});

export default Workspace;
