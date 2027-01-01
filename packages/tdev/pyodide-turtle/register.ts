import { Access } from '@tdev-api/document';
import Activity from '@tdev-models/Activity';
import { rootStore } from '@tdev-stores/rootStore';
import Workspace from './src/components/Workspace';

const register = () => {
    rootStore.activityStore.registerActivityType({
        type: 'turtle',
        name: 'Turtle-Seiten',
        // everyone writes their own program, only teachers see those of others
        sharedAccess: Access.None_DocumentRoot,
        model: Activity,
        component: Workspace
    });
};

register();
