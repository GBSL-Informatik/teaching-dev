import { useClientLib } from '@tdev-hooks/useClientLib';
import type { ActivityContentProps } from '@tdev-models/ActivityType';
import type * as PyodideLib from '@tdev/pyodide-code/components/Pyodide';
import { observer } from 'mobx-react-lite';
import { EDITOR_PROPS } from '../../models/editorMeta';
import Stage from '../Stage';
import styles from './styles.module.scss';

// register.ts is part of every page: the editor must not be, and fails in the server-side rendering there.
const importEditor = () => import('@tdev/pyodide-code/components/Pyodide');

/** The content of a turtle activity: every user saves their own program on the activity's document root. */
const Workspace = observer(({ activity }: ActivityContentProps) => {
    const Editor = useClientLib<typeof PyodideLib>(importEditor, '@tdev/pyodide-code/components/Pyodide');
    return (
        <div className={styles.workspace}>
            <Stage activity={activity} />
            <div className={styles.editor}>
                {Editor && <Editor.default id={activity.id} {...EDITOR_PROPS} />}
            </div>
        </div>
    );
});

export default Workspace;
