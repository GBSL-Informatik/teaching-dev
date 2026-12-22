import Pyodide from '@tdev/pyodide-code/components/Pyodide';
import Stage from '../Stage';
import styles from './styles.module.scss';

interface Props {
    /** The document root id of the code, which every user saves for themselves. */
    id: string;
}

const INITIAL_CODE = 'from turtle import *\n\n';

const Workspace = ({ id }: Props) => {
    return (
        <div className={styles.workspace}>
            <Stage id={id} />
            <div className={styles.editor}>
                <Pyodide id={id} title="turtle.py" lang="py" code={INITIAL_CODE} />
            </div>
        </div>
    );
};

export default Workspace;
