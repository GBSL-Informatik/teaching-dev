import source from '!!raw-loader!./src/python/turtle.py';
import { defineWorkerExtension } from '@tdev/pyodide-code/extensions';
import type { TurtleFrame } from './protocol';
import TurtleChannel from './src/worker/TurtleChannel';

export default defineWorkerExtension<TurtleFrame>(
    (context) => ({
        _turtle_bridge: {
            create_channel: () => new TurtleChannel(context)
        }
    }),
    { turtle: source }
);
