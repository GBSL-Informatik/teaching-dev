import Layout from '@theme/Layout';
import clsx from 'clsx';

import BrowserOnly from '@docusaurus/BrowserOnly';
import { matchPath, useLocation } from '@docusaurus/router';
import siteConfig from '@generated/docusaurus.config';
import { mdiEmoticonSad } from '@mdi/js';
import Icon from '@mdi/react';
import { ContainerType } from '@tdev-api/document';
import Loader from '@tdev-components/Loader';
import PermissionsPanel from '@tdev-components/PermissionsPanel';
import NoAccess from '@tdev-components/shared/NoAccess';
import { useGlobalFirstMainDocument } from '@tdev-hooks/useGlobalFirstMainDocument';
import { useStore } from '@tdev-hooks/useStore';
import type DynamicDocumentRoots from '@tdev-models/documents/DynamicDocumentRoots';
import { ModelMeta } from '@tdev-models/documents/DynamicDocumentRoots';
import { NoneAccess } from '@tdev-models/helpers/accessPolicy';
import { observer } from 'mobx-react-lite';
import React from 'react';
import RoomPage from './RoomPage';
import styles from './styles.module.scss';

const NoRoom = () => {
    return (
        <div className={clsx('alert alert--warning', styles.alert)} role="alert">
            <Icon path={mdiEmoticonSad} size={1} color="var(--ifm-color-warning)" />
            Kein Raum ausgewählt!
        </div>
    );
};

const NoType = ({ dynamicRoot }: { dynamicRoot: DynamicDocumentRoots<ContainerType> }) => {
    return (
        <div className={clsx('alert alert--warning', styles.alert)} role="alert">
            <Icon path={mdiEmoticonSad} size={1} color="var(--ifm-color-warning)" />
            Unbekannter Raum-Typ "{dynamicRoot.containerType}".
        </div>
    );
};

export const NotCreated = ({ message }: { message?: React.ReactNode }) => {
    return (
        <div className={clsx('alert alert--warning', styles.alert)} role="alert">
            <Icon path={mdiEmoticonSad} size={1} color="var(--ifm-color-warning)" />
            {message ?? 'Dieser Dokument-Container wurde noch nicht erzeugt. Warten auf die Lehrperson.'}
            <div style={{ flexGrow: 1, flexBasis: 0 }} />
            <Loader noLabel />
        </div>
    );
};

type PathParams = { rootId: string; docContainerId: string };
const PATHNAME_PATTERN = `${siteConfig.baseUrl}rooms/:rootId/:docContainerId?`;

interface RoomSwitcherProps {
    dynamicRoot: DynamicDocumentRoots<ContainerType>;
    docContainerId: string;
}

const RoomSwitcher = observer((props: RoomSwitcherProps) => {
    const { dynamicRoot, docContainerId } = props;
    const componentStore = useStore('componentStore');
    const RoomComp = componentStore.containerComponent(dynamicRoot.containerType);
    const socketStore = useStore('socketStore');
    React.useEffect(() => {
        socketStore.joinRoom(docContainerId);
        dynamicRoot.linkedDocumentContainersMap.get(docContainerId)?.loadDocuments();
        return () => {
            socketStore.leaveRoom(docContainerId);
        };
    }, [dynamicRoot, socketStore.socketId]);
    if (!RoomComp || !dynamicRoot.linkedDocumentContainersMap.get(docContainerId)) {
        return <NoType dynamicRoot={dynamicRoot} />;
    }
    return <RoomComp documentContainer={dynamicRoot.linkedDocumentContainersMap.get(docContainerId)!} />;
});

interface Props {
    dynamicRoot: DynamicDocumentRoots<ContainerType>;
    docContainerId: string;
}

const RoomComponent = observer((props: Props): React.ReactNode => {
    const { dynamicRoot, docContainerId } = props;
    React.useEffect(() => {
        if (dynamicRoot && dynamicRoot.linkedDocumentContainersMap.size === 0) {
            dynamicRoot.loadDocumentRoots();
        }
    }, [dynamicRoot, docContainerId]);

    if (!dynamicRoot || !dynamicRoot.documentRootIds.has(docContainerId)) {
        return <NoRoom />;
    }
    if (NoneAccess.has(dynamicRoot.root?.permission)) {
        return (
            <>
                <NoAccess header={dynamicRoot.containerType}>
                    <PermissionsPanel documentRootId={dynamicRoot.documentRootId} />
                </NoAccess>
            </>
        );
    }
    return <RoomSwitcher dynamicRoot={dynamicRoot} docContainerId={docContainerId} />;
});

interface WithModelProps {
    rootId: string;
    docContainerId: string;
}

const WithDocumentRoot = observer((props: WithModelProps): React.ReactNode => {
    const { rootId, docContainerId } = props;
    const meta = React.useMemo(() => new ModelMeta({ type: 'dummy' as ContainerType }), []);
    const dynDoc = useGlobalFirstMainDocument(rootId, meta, false);

    if (!rootId || !dynDoc) {
        return <NoRoom />;
    }

    if (dynDoc.isDummy) {
        return <NotCreated />;
    }
    return <RoomComponent dynamicRoot={dynDoc} docContainerId={docContainerId} />;
});

interface WithParentRootProps {
    path: string;
}
const WithRouteParams = observer((props: WithParentRootProps) => {
    const routeParams = matchPath<PathParams>(props.path, PATHNAME_PATTERN);
    const { rootId, docContainerId } = routeParams?.params || {};
    if (!rootId) {
        return <NoRoom />;
    }
    // Two segments: a room of the old dynamic document roots, removed in phase 3 of #419
    if (docContainerId) {
        return <WithDocumentRoot rootId={rootId} docContainerId={docContainerId} />;
    }
    return (
        <div className={clsx(styles.wrapper)}>
            <div className={clsx(styles.rooms)}>
                <RoomPage roomId={rootId} />
            </div>
        </div>
    );
});

const Rooms = observer(() => {
    const location = useLocation();
    return (
        <Layout title={`Räume`}>
            <BrowserOnly fallback={<Loader />}>
                {() => <WithRouteParams path={location.pathname} />}
            </BrowserOnly>
        </Layout>
    );
});

export default Rooms;
