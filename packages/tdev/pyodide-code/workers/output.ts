import type { PyodideAPI } from 'pyodide';
import type { Context } from '../messages';

export const captureOutput = (
    pyodide: PyodideAPI,
    id: string,
    context: Pick<Context, 'postMessage' | 'getTime'>
) => {
    const stdout = createOutputWriter((message) =>
        context.postMessage({ type: 'log', message, id, timeStamp: context.getTime() })
    );
    const stderr = createOutputWriter((message) =>
        context.postMessage({ type: 'error', message, id, timeStamp: context.getTime() })
    );
    pyodide.setStdout(stdout);
    pyodide.setStderr(stderr);

    /** Sends the remaining output; the caller waits for its delivery with drain(). */
    const finish = () => {
        try {
            pyodide.runPython('__import__("sys").stdout.flush(); __import__("sys").stderr.flush()');
        } finally {
            stdout.flush();
            stderr.flush();
            pyodide.setStdout(undefined);
            pyodide.setStderr(undefined);
        }
    };

    return {
        finish,
        clear() {
            stdout.flush();
            stderr.flush();
            context.postMessage({ type: 'clear', id, timeStamp: context.getTime() });
        }
    };
};

const createOutputWriter = (send: (message: string) => void) => {
    const decoder = new TextDecoder();
    let partial = '';
    const append = (text: string) => {
        const lines = `${partial}${text}`.split('\n');
        partial = lines.pop() || '';
        for (const line of lines) {
            send(line);
        }
    };
    const flushPartial = () => {
        if (partial) {
            send(partial);
            partial = '';
        }
    };
    return {
        write(buffer: Uint8Array) {
            append(decoder.decode(buffer, { stream: true }));
            return buffer.length;
        },
        fsync: flushPartial,
        flush() {
            append(decoder.decode());
            flushPartial();
        }
    };
};
