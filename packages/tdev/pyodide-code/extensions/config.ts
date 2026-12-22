import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ExtensionConfig {
    name: string;
    worker: string;
    client: string;
}

export interface ExtensionDescriptor extends ExtensionConfig {
    showcase?: string;
}

export interface PluginOptions {
    extensions?: (ExtensionConfig | string)[];
    /** Adds the extensions that ship with Teaching Dev, such as turtle. Default: `true`. */
    defaultExtensions?: boolean;
}

/** Extension folders next to this package; `updateTdev` copies all of packages/tdev to each site. */
const DEFAULT_EXTENSION_DIRECTORIES = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../pyodide-turtle')
];

/**
 * The site's extensions, preceded by the default extensions it does not configure itself.
 * A configured extension with the same name replaces a default one.
 */
export const withDefaultExtensions = (
    siteDir: string,
    options: PluginOptions
): NonNullable<PluginOptions['extensions']> => {
    const extensions = options.extensions ?? [];
    if (options.defaultExtensions === false || !Array.isArray(extensions)) {
        return extensions;
    }
    const configuredNames = new Set(
        extensions.map((extension) =>
            typeof extension === 'string'
                ? readExtensionDescriptor(path.resolve(siteDir, extension)).name
                : extension?.name
        )
    );
    const defaults = DEFAULT_EXTENSION_DIRECTORIES.filter(
        (directory) =>
            existsSync(path.join(directory, 'extension.json')) &&
            !configuredNames.has(readExtensionDescriptor(directory).name)
    );
    return [...defaults, ...extensions];
};

export const resolveExtensions = (siteDir: string, options: PluginOptions): ExtensionConfig[] => {
    const extensions = options.extensions ?? [];
    if (!Array.isArray(extensions)) {
        throw new Error('Pyodide extensions must be an array.');
    }
    const names = new Set<string>();
    return extensions.map((configuration) => {
        const directory = typeof configuration === 'string' ? path.resolve(siteDir, configuration) : siteDir;
        const extension =
            typeof configuration === 'string' ? readExtensionDescriptor(directory) : configuration;
        if (!extension || typeof extension.name !== 'string' || !/^[a-zA-Z][\w-]*$/.test(extension.name)) {
            throw new Error('Each Pyodide extension needs a name starting with a letter.');
        }
        if (names.has(extension.name)) {
            throw new Error(`Duplicate Pyodide extension: ${extension.name}`);
        }
        names.add(extension.name);
        const resolve = createRequire(path.join(directory, 'package.json')).resolve;
        const resolveEntry = (entry: string, side: string) => {
            try {
                if (typeof entry !== 'string' || !entry) {
                    throw new Error('An entry must be a non-empty path.');
                }
                const entryPath = typeof configuration === 'string' ? path.resolve(directory, entry) : entry;
                return resolve(entryPath);
            } catch {
                throw new Error(
                    `Cannot resolve ${side} entry for Pyodide extension ${extension.name}: ${entry}`
                );
            }
        };
        return {
            name: extension.name,
            worker: resolveEntry(extension.worker, 'worker'),
            client: resolveEntry(extension.client, 'client')
        };
    });
};

export const createRegistrySource = (extensions: ExtensionConfig[], side: 'worker' | 'client'): string => {
    const imports = extensions.map(
        (extension, index) => `import extension${index} from ${JSON.stringify(extension[side])};`
    );
    const methods = side === 'worker' ? ['createModules'] : ['createStore', 'handleMessage'];
    const validations = extensions.map((extension, index) => {
        const requiredMethods = methods.map((method) => `${method}()`).join(' and ');
        const message = `Pyodide extension "${extension.name}": ${side} entry must default-export an object with ${requiredMethods}.`;
        const invalidMethods = methods
            .map((method) => `typeof extension${index}?.${method} !== 'function'`)
            .join(' || ');
        return [`if (${invalidMethods}) {`, `    throw new Error(${JSON.stringify(message)});`, '}'].join(
            '\n'
        );
    });
    const registrations = extensions.map(
        (extension, index) => `{ name: ${JSON.stringify(extension.name)}, extension: extension${index} }`
    );
    return [...imports, ...validations, `export default [${registrations.join(', ')}];`].join('\n');
};

export const readExtensionDescriptor = (directory: string): ExtensionDescriptor => {
    const descriptorPath = path.join(directory, 'extension.json');
    let source: string;
    try {
        source = readFileSync(descriptorPath, 'utf8');
    } catch {
        throw new Error(`Cannot read Pyodide extension descriptor: ${descriptorPath}`);
    }
    let descriptor: unknown;
    try {
        descriptor = JSON.parse(source);
    } catch {
        throw new Error(`Invalid JSON in Pyodide extension descriptor: ${descriptorPath}`);
    }
    if (
        !descriptor ||
        typeof descriptor !== 'object' ||
        !('name' in descriptor) ||
        typeof descriptor.name !== 'string' ||
        !('worker' in descriptor) ||
        typeof descriptor.worker !== 'string' ||
        !('client' in descriptor) ||
        typeof descriptor.client !== 'string'
    ) {
        throw new Error(
            `Invalid Pyodide extension descriptor: ${descriptorPath}. Expected name, worker, and client string fields.`
        );
    }
    if (!/^[a-zA-Z][\w-]*$/.test(descriptor.name)) {
        throw new Error(`Invalid Pyodide extension name in ${descriptorPath}: ${descriptor.name}`);
    }
    const showcase = 'showcase' in descriptor ? descriptor.showcase : undefined;
    if (showcase !== undefined && (typeof showcase !== 'string' || !showcase.trim())) {
        throw new Error(`Invalid showcase in ${descriptorPath}. Expected a relative directory path.`);
    }
    return {
        name: descriptor.name,
        worker: descriptor.worker,
        client: descriptor.client,
        ...(showcase !== undefined ? { showcase } : {})
    };
};
