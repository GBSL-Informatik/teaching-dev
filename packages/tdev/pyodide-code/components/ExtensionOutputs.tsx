import { observer } from 'mobx-react-lite';
import { Fragment } from 'react';
import type PyodideCode from '../models/PyodideCode';

interface Props {
    code: PyodideCode;
}

const ExtensionOutputs = observer(({ code }: Props) => {
    return code.pyodideStore.extensions.editorOutputs.map((output, index) => (
        <Fragment key={index}>{output.render(code)}</Fragment>
    ));
});

export default ExtensionOutputs;
