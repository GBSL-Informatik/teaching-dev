import { rootStore } from '@tdev-stores/rootStore';
import { createModel } from './src/models/TurtlePage';
import { ModelMeta } from './src/models/TurtlePage/ModelMeta';

const register = () => {
    rootStore.documentStore.registerDocumentType({
        type: 'turtle_page',
        factory: createModel,
        defaultMeta: new ModelMeta()
    });
};

register();
