import { Access, DocumentType } from '@tdev-api/document';
import { Config } from '@tdev-api/documentRoot';
import { useComputed } from '@tdev-hooks/useComputed';
import { useStore } from '@tdev-hooks/useStore';
import DocumentRoot, { TypeMeta } from '@tdev-models/DocumentRoot';
import { reaction } from 'mobx';
import React from 'react';
import { useDummyId } from './useDummyId';

/**
 * 1. create a dummy documentRoot with default (meta) data
 * 2. create a dummy document with default (meta) data
 * 3. when component mounts, check if the documentRoot is already in the store
 * 4. if not:
 *      1. add the dummy document to the store
 *      2. add the dummy documentRoot to the store
 *      3. if an id was provided, load or create the documentRoot and it's documents from the api
 *      4. cleanup the dummy document
 */
export const useDocumentRoot = <Type extends DocumentType>(
    id: string | undefined,
    meta: TypeMeta<Type>,
    addDummyToStore: boolean = true,
    access: Partial<Config> = {},
    skipCreate?: boolean,
    loadOnlyType?: DocumentType
): DocumentRoot<Type> => {
    const defaultRootDocId = useDummyId();
    const userStore = useStore('userStore');
    const documentRootStore = useStore('documentRootStore');
    const hasElevatedAccess = useComputed(() => !!userStore.current?.hasElevatedAccess, [userStore]);
    // Known limitation: the dummy keeps its first id when the id prop changes, which only happens in dev.
    const [dummyDocumentRoot] = React.useState(
        () =>
            new DocumentRoot(
                {
                    id: id || defaultRootDocId,
                    access: Access.RW_DocumentRoot,
                    sharedAccess: Access.None_DocumentRoot
                },
                meta,
                documentRootStore,
                true
            )
    );

    /** initial load */
    React.useEffect(() => {
        const disposer = reaction(
            () => documentRootStore.find(id),
            (docRoot) => {
                if (docRoot) {
                    if (isLoadedWithoutMeta(docRoot) && meta.type !== docRoot.type) {
                        documentRootStore.adoptMeta(docRoot, meta);
                        return;
                    }
                    if (docRoot.isLoadable && !docRoot.isLoaded) {
                        documentRootStore.loadInNextBatch(
                            id!,
                            meta,
                            { skipCreate: !!skipCreate, documentType: loadOnlyType, documentRoot: 'replace' },
                            access
                        );
                    }
                    return;
                }
                if (addDummyToStore) {
                    documentRootStore.addDocumentRoot(dummyDocumentRoot);
                }
                if (!id) {
                    dummyDocumentRoot.setLoaded();
                    return;
                }

                /**
                 * load the documentRoot and it's documents from the api.
                 */
                documentRootStore.loadInNextBatch(
                    id,
                    meta,
                    { skipCreate: !!skipCreate, documentType: loadOnlyType },
                    access
                );
            },
            { fireImmediately: true }
        );
        return () => {
            disposer();
            // Only remove dummies with a generated id (useDummyId): removing by `id` would remove loaded models.
            documentRootStore.removeFromStore(defaultRootDocId, true);
        };
    }, [documentRootStore, id, loadOnlyType]);

    React.useEffect(() => {
        if (!id || !hasElevatedAccess) {
            return;
        }
        return reaction(
            () => documentRootStore.find(id)?._triggerDocumentReload,
            () => {
                const docRoot = documentRootStore.find(id);
                if (!docRoot) {
                    return;
                }
                if (docRoot.mainDocument) {
                    return;
                }
                if (userStore.isUserSwitched) {
                    documentRootStore.loadInNextBatch(id, meta, {
                        documentRoot: 'addIfMissing',
                        skipCreate: true,
                        documentType: loadOnlyType
                    });
                } else {
                    documentRootStore.loadInNextBatch(
                        id,
                        meta,
                        { skipCreate: !!skipCreate, documentType: loadOnlyType },
                        access
                    );
                }
            },
            { fireImmediately: true }
        );
    }, [id, hasElevatedAccess]);

    // TODO: is this needed, or only a dev convenience?
    // React.useEffect(() => {
    //     const rootDoc = documentRootStore.find<Type>(id);
    //     if (!rootDoc || !rootDoc.isLoaded) {
    //         return;
    //     }
    //     const hash = MetaHasher.toHashSync(meta.props);
    //     if (hash === rootDoc._metaHash) {
    //         return;
    //     }
    //     if (documentStore.taskableTypes.has(meta.type)) {
    //         const isNested =
    //             !!(meta.props as { qid?: string }).qid && !(rootDoc.meta.props as { qid?: string }).qid;
    //         if (isNested) {
    //             return;
    //         }
    //     }
    //     // update the metadata for this documentRoot, because it changed since the last load
    //     documentRootStore.addDocumentRoot(
    //         new DocumentRoot(
    //             {
    //                 id: rootDoc.id,
    //                 access: rootDoc.rootAccess,
    //                 sharedAccess: rootDoc.sharedAccess
    //             },
    //             meta,
    //             documentRootStore,
    //             false
    //         )
    //     );
    // }, [id, meta]);

    const rootDoc = documentRootStore.find<Type>(id);
    return rootDoc || dummyDocumentRoot;
};

/** E.g. the content of an activity, see `Activity.loadContent`. */
const isLoadedWithoutMeta = (docRoot: DocumentRoot<DocumentType>) =>
    docRoot.isUnknown && docRoot.isLoaded && !docRoot.isDummy;
