import Link from '@docusaurus/Link';
import Pyodide from '@tdev/pyodide-code/components/Pyodide';
import { observer } from 'mobx-react-lite';
import { TURTLE_PATH } from '../../../route';
import { useRememberPage } from '../../hooks/useRememberPage';
import Stage from '../Stage';
import styles from './styles.module.scss';

interface Props {
    /** The document root id of the code, which every user saves for themselves. */
    id: string;
}

const INITIAL_CODE = 'from turtle import *\n\n';

const Workspace = observer(({ id }: Props) => {
    useRememberPage(id);
    return (
        <>
            <Link to={TURTLE_PATH}>Meine Turtle-Seiten</Link>
            <div className={styles.workspace}>
                <Stage id={id} />
                <div className={styles.editor}>
                    <Pyodide id={id} title="turtle.py" lang="py" code={INITIAL_CODE} />
                </div>
            </div>
        </>
    );
});

export default Workspace;
