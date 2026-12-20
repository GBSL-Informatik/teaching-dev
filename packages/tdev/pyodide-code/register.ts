import { mdiLanguagePython } from '@mdi/js';
import { MetaInit } from '@tdev-models/documents/iCode/iCodeMeta';
import { LiveCode } from '@tdev-stores/ComponentStore';
import { rootStore } from '@tdev-stores/rootStore';
import ViewStore from '@tdev-stores/ViewStores';
import DocumentView from './components/DocumentView';
import ExtensionOutputs from './components/ExtensionOutputs';
import Footer from './components/Footer';
import Header from './components/Header';
import { ModelMeta } from './models/ModelMeta';
import { createModel } from './models/PyodideCode';
import PyodideStore from './stores/PyodideStore';

const createStore = (viewStore: ViewStore) => {
    return new PyodideStore(viewStore);
};

const createModelMeta = (props: Partial<MetaInit>) => new ModelMeta(props);

const register = () => {
    rootStore.viewStore.registerStore('pyodideStore', createStore);
    rootStore.componentStore.registerEditorComponent('pyodide_code', {
        Header: Header,
        Footer: Footer,
        Meta: ExtensionOutputs,
        createModelMeta: createModelMeta,
        codeBlockMetastringMatcher: (metaLiveCode: LiveCode) => {
            if (metaLiveCode === 'live_pyo') {
                return 'pyodide_code';
            }
            return undefined;
        }
    });
    rootStore.documentStore.registerDocumentType({
        type: 'pyodide_code',
        factory: createModel,
        defaultMeta: createModelMeta({}),
        fileExtensions: [
            {
                name: 'Python (Pyodide)',
                description: 'Standard Python, ohne Turtle-Grafik',
                extension: '.pyo',
                priority: 5.5,
                icon: mdiLanguagePython,
                iconColor: 'light-dark(#3b87c5, #49a0e7)',
                defaultData: { code: '' }
            }
        ]
    });
    rootStore.componentStore.registerDocumentView('pyodide_code', DocumentView);
};

register();
