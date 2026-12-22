import source from '!!raw-loader!./webio.py';
import type { PyodideAPI } from 'pyodide';
import { PY_WEBIO_BRIDGE } from '../config';
import type WorkerEventSession from './WorkerEventSession';
import { registerJsModule } from './registerJsModule';
import { registerPythonModule } from './registerPythonModule';

/** Makes `webio` importable for one execution; it runs only when the code imports it. */
export const installWebio = (pyodide: PyodideAPI, session: WorkerEventSession) => {
    registerJsModule(pyodide, PY_WEBIO_BRIDGE, {
        open: (sources: string) => session.open(sources),
        next_event: () => session.nextEvent(),
        next_frame: (delayMs: number) => session.nextFrame(delayMs),
        stop: () => session.stop(),
        close: () => session.close()
    });
    registerPythonModule(pyodide, 'webio', source);

    const runAfterScript = async () => {
        const namespace = pyodide.runPython('dict()');
        try {
            // Without an import of webio, no function can have been registered to run.
            await pyodide.runPythonAsync(
                'webio = __import__("sys").modules.get("webio")\nif webio: await webio._run_after_script()',
                { globals: namespace }
            );
        } finally {
            namespace.destroy();
        }
    };
    return { runAfterScript };
};
