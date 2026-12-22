import type { SiteConfig } from '@tdev/siteConfig/siteConfig';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { PyodideDocsOptions } from '.';
import pyodidePlugin, { type PluginOptions } from '../plugin';

/** `defaultExtensions` is false when the site does not use the Pyodide plugin. */
export const pyodideDocsOptions = (
    siteConfig: SiteConfig
): PyodideDocsOptions & { defaultExtensions: boolean } => {
    const resolve = createRequire(import.meta.url).resolve;
    const pluginPath = resolve('../plugin.ts');
    let extensions: PluginOptions['extensions'];
    let defaultExtensions = false;
    for (const configuration of siteConfig.plugins ?? []) {
        const [plugin, options] = Array.isArray(configuration) ? configuration : [configuration, {}];
        if (isPyodidePlugin(plugin, pluginPath)) {
            extensions = (options as PluginOptions).extensions;
            defaultExtensions = (options as PluginOptions).defaultExtensions ?? true;
        }
    }
    return {
        websiteDir: path.resolve(siteConfig.websiteDir ?? 'website'),
        extensions,
        defaultExtensions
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
