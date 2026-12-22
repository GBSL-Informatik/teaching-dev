import { observer } from 'mobx-react-lite';
import type PyodideCode from '../models/PyodideCode';

interface Props {
    code: PyodideCode;
}

const ExtensionOutputs = observer(({ code }: Props) => {
    return code.pyodideStore.extensions.editorOutputs.map(({ name, Component, store }) => (
        <Component key={name} code={code} store={store} />
    ));
});

export default ExtensionOutputs;
