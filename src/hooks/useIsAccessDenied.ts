import { useComputed } from '@tdev-hooks/useComputed';
import { useStore } from '@tdev-hooks/useStore';

export const useIsAccessDenied = (documentRootId: string | undefined) => {
    const documentRootStore = useStore('documentRootStore');
    return useComputed(
        () => !!documentRootStore.find(documentRootId)?.isAccessDenied,
        [documentRootStore, documentRootId]
    );
};
