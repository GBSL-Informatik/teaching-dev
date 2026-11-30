import BrowserOnly from '@docusaurus/BrowserOnly';
import Loader from '@tdev-components/Loader';
import clsx from 'clsx';
import { observer } from 'mobx-react-lite';
import React from 'react';
import { useCmsStore } from '../hooks/useCmsStore';
import CmsLayout from './CmsLayout';
import CmsRoute from './CmsRoute';
import Directory from './MdxEditor/Directory';
import EditorNav from './MdxEditor/EditorNav';
import { useLoadedFile } from './MdxEditor/hooks/useLoadedFile';
import ShowFile from './ShowFile';
import styles from './styles.module.scss';

const CmsLandingPage = observer(() => {
    const cmsStore = useCmsStore();
    const { activeEntry, viewStore } = cmsStore;
    const entry = useLoadedFile(activeEntry);
    React.useEffect(() => cmsStore.watchLocalChanges(), [cmsStore]);
    if (!cmsStore.backend || !entry) {
        return <Loader label="Laden..." />;
    }
    return (
        <main className={clsx(styles.cms, viewStore.showFileTree && styles.showFileTree)}>
            <div className={clsx(styles.header)}>
                <EditorNav />
            </div>
            <div className={clsx(styles.fileTree, viewStore.showFileTree && styles.showFileTree)}>
                <Directory
                    dir={cmsStore.rootDir}
                    className={clsx(styles.tree)}
                    contentClassName={clsx(styles.treeContent)}
                    showActions="hover"
                    compact
                    showAvatar
                />
            </div>
            <div className={clsx(styles.content)}>
                <ShowFile file={entry} />
            </div>
        </main>
    );
});

const Cms = () => {
    return (
        <CmsLayout>
            <BrowserOnly fallback={<Loader />}>
                {() => (
                    <CmsRoute>
                        <CmsLandingPage />
                    </CmsRoute>
                )}
            </BrowserOnly>
        </CmsLayout>
    );
};

export default Cms;
