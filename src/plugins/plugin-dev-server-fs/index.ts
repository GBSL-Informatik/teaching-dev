import type { LoadContext, Plugin } from '@docusaurus/types';
import type { Configuration as DevServerConfiguration } from 'webpack-dev-server';
import { parseAllowedHosts } from './allowedHosts';
import { DEV_SERVER_FS_PLUGIN_NAME, DEV_SERVER_FS_ROUTE } from './constants';
import { createDevServerFsHandler } from './handler';

/**
 * Lets the browser read and write the files of the site through the dev server (`yarn start`),
 * e.g. to save annotated images. See `src/api/devServerFs.ts` for the client.
 */
const devServerFsPlugin = (context: LoadContext): Plugin => {
    return {
        name: DEV_SERVER_FS_PLUGIN_NAME,
        async contentLoaded({ actions }) {
            // tells the browser that the files can be read and written, see `IS_DEV_SERVER_FS_AVAILABLE`
            if (process.env.NODE_ENV === 'development') {
                actions.setGlobalData({});
            }
        },
        configureWebpack(_config, isServer) {
            if (isServer || process.env.NODE_ENV !== 'development') {
                return;
            }
            const allowedHosts = parseAllowedHosts(process.env.DEV_SERVER_FS_ALLOWED_HOSTS);
            const handler = createDevServerFsHandler(context.siteDir, allowedHosts);
            const devServer: DevServerConfiguration = {
                setupMiddlewares: (middlewares) => {
                    middlewares.unshift({
                        name: 'tdev-dev-server-fs',
                        path: DEV_SERVER_FS_ROUTE,
                        middleware: handler
                    });
                    // webpack-merge calls the setupMiddlewares of docusaurus and this one with the same
                    // array and concatenates the results: returning it again would duplicate every middleware.
                    return [];
                }
            };
            return { devServer };
        }
    };
};

export default devServerFsPlugin;
