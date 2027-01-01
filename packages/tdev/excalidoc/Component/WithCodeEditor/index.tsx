import Loader from '@tdev-components/Loader';
import PermissionsPanel from '@tdev-components/PermissionsPanel';
import CodeEditor from '@tdev-components/shared/CodeEditor';
import { useFirstRealMainDocument } from '@tdev-hooks/useFirstRealMainDocument';
import { useStore } from '@tdev-hooks/useStore';
import { Source } from '@tdev-models/iDocument';
import { ModelMeta } from '@tdev/excalidoc/model/ModelMeta';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { ExcalidocComponent, Props } from '..';
import Image from '../Preview/Image';
import styles from './styles.module.scss';

const ExcalidocWithCodeEditor = observer((props: Props) => {
    const meta = React.useMemo(
        () => new ModelMeta(props),
        [props.id, props.defaultElements, props.defaultFiles, props.defaultImage]
    );
    const doc = useFirstRealMainDocument(props.id, meta);
    const [showEditor, setShowEditor] = React.useState(false);
    const userStore = useStore('userStore');
    if (!doc) {
        return <Loader />;
    }
    if (!doc.canDisplay && !userStore.isUserSwitched) {
        return (
            <div>
                <PermissionsPanel documentRootId={props.id} />
                <Image />
            </div>
        );
    }

    return (
        <div className={clsx(styles.withCodeEditor)}>
            <div className={clsx(styles.excalidraw, styles.item)}>
                <ExcalidocComponent
                    {...props}
                    allowImageInsertion={false}
                    onEdit={setShowEditor}
                    libraryItems={undefined}
                    doc={doc}
                    onlyCommitValidChanges
                    zenMode={false}
                />
            </div>
            <div className={clsx(styles.editor, styles.item)}>
                {doc.isInitialized && (
                    <CodeEditor
                        value={JSON.stringify(doc.data.elements, null, 2)}
                        lang="json"
                        maxLines={showEditor ? 30 : 20}
                        readonly={!showEditor}
                        focus={false}
                        onChange={(value) => {
                            if (!value) {
                                return;
                            }
                            try {
                                const elements = JSON.parse(value);
                                elements.forEach((element: { version: number }) => {
                                    element.version = element.version + 1;
                                });
                                doc.setData(
                                    {
                                        image: '',
                                        files: {},
                                        elements
                                    },
                                    Source.API,
                                    new Date()
                                );
                            } catch (e) {
                                console.error(e);
                            }
                        }}
                    />
                )}
            </div>
        </div>
    );
});

export default ExcalidocWithCodeEditor;
