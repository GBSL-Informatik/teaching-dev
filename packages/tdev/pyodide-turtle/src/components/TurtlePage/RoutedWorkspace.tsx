import { matchPath, useLocation } from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { validate as isUuid } from 'uuid';
import { TURTLE_PATH } from '../../../route';
import Workspace from '../Workspace';
import Overview from './Overview';

const RoutedWorkspace = () => {
    const { pathname } = useLocation();
    const pattern = `${useBaseUrl(TURTLE_PATH)}:id`;
    const id = matchPath<{ id: string }>(pathname, pattern)?.params.id;
    if (!id || !isUuid(id)) {
        return <Overview hasInvalidId={!!id} />;
    }
    return <Workspace key={id} id={id} />;
};

export default RoutedWorkspace;
