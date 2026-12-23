import { useStore } from '@tdev-hooks/useStore';
import { when } from 'mobx';
import { useEffect } from 'react';
import { useTurtlePagesRoot } from './useTurtlePagesRoot';

/** Adds the page to the turtle pages of the user. Use it in observers. */
export const useRememberPage = (pageId: string) => {
    const documentStore = useStore('documentStore');
    const userStore = useStore('userStore');
    const pagesRoot = useTurtlePagesRoot();

    useEffect(
        () =>
            when(
                () => pagesRoot._canInitializeDocuments,
                () => {
                    if (pagesRoot.documents.some((page) => page.uniqOnRoot === pageId)) {
                        return;
                    }
                    void documentStore.create({
                        documentRootId: pagesRoot.id,
                        authorId: userStore.current!.id,
                        type: 'turtle_page',
                        // The api returns the existing entry if another tab has just created it.
                        uniqOnRoot: pageId,
                        data: { pageId, name: '' }
                    });
                }
            ),
        [documentStore, userStore, pagesRoot, pageId]
    );
};
