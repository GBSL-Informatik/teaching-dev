import type { PyodideAPI } from 'pyodide';
import type { PyCallable } from 'pyodide/ffi';

/**
 * Installs an import hook that runs a registered module's source only when it is first imported,
 * so an extension module the code does not import costs nothing per execution.
 * The last expression is the `register(name, source)` function.
 */
const IMPORT_HOOK_SOURCE = `
import sys
from importlib.abc import InspectLoader, MetaPathFinder
from importlib.util import spec_from_loader

# An InspectLoader, so that tracebacks can show the module's source lines.
class ExtensionModuleFinder(MetaPathFinder, InspectLoader):
    def __init__(self):
        self.sources = {}

    def find_spec(self, name, path=None, target=None):
        if name not in self.sources:
            return None
        return spec_from_loader(name, self, origin=f'{name}.py')

    def get_source(self, name):
        return self.sources[name]

    def get_code(self, name):
        return compile(self.sources[name], f'{name}.py', 'exec')

    def exec_module(self, module):
        module.__file__ = module.__spec__.origin
        super().exec_module(module)

finder = ExtensionModuleFinder()
sys.meta_path.insert(0, finder)

def register(name, source):
    finder.sources[name] = source
    # A module imported by an earlier execution is created again on its next import.
    sys.modules.pop(name, None)

register
`;

const registerFunctions = new WeakMap<PyodideAPI, PyCallable>();

const getRegisterFunction = (pyodide: PyodideAPI) => {
    const existing = registerFunctions.get(pyodide);
    if (existing) {
        return existing;
    }
    const namespace = pyodide.runPython('dict()');
    try {
        const register: PyCallable = pyodide.runPython(IMPORT_HOOK_SOURCE, { globals: namespace });
        registerFunctions.set(pyodide, register);
        return register;
    } finally {
        namespace.destroy();
    }
};

/** Makes `source` importable as module `name`; it runs on the first import of each execution. */
export const registerPythonModule = (pyodide: PyodideAPI, name: string, source: string) => {
    getRegisterFunction(pyodide)(name, source);
};
