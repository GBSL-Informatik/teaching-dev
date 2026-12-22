import type { SiteConfig } from '@tdev/siteConfig/siteConfig';
import { createRequire } from 'node:module';
import path from 'node:path';
import pyodidePlugin, { type PluginOptions } from '../plugin';

export interface PyodideSiteOptions {
    websiteDir: string;
    /** The Pyodide plugin's options; undefined when the site does not use the plugin. */
    pluginOptions?: PluginOptions;
}

export const pyodideDocsOptions = (siteConfig: SiteConfig): PyodideSiteOptions => {
    const resolve = createRequire(import.meta.url).resolve;
    const pluginPath = resolve('../plugin.ts');
    let pluginOptions: PluginOptions | undefined;
    for (const configuration of siteConfig.plugins ?? []) {
        const [plugin, options] = Array.isArray(configuration) ? configuration : [configuration, {}];
        if (isPyodidePlugin(plugin, pluginPath)) {
            pluginOptions = (options ?? {}) as PluginOptions;
        }
    }
    return {
        websiteDir: path.resolve(siteConfig.websiteDir ?? 'website'),
        pluginOptions
    };
};

const isPyodidePlugin = (plugin: unknown, pluginPath: string): boolean => {
    if (
        plugin === pyodidePlugin ||
        plugin === '@tdev/pyodide-code/plugin' ||
        plugin === '@tdev/pyodide-code/plugin.ts'
    ) {
        return true;
    }
    if (typeof plugin !== 'string' || (!plugin.startsWith('.') && !path.isAbsolute(plugin))) {
        return false;
    }
    const resolvedPath = path.resolve(plugin);
    return resolvedPath === pluginPath || `${resolvedPath}.ts` === pluginPath;
};
