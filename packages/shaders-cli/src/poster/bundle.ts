import { build, type Plugin } from 'esbuild';
import { access, readFile } from 'node:fs/promises';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface BundlePosterOpts {
  from: string;
  exportName: string;
  projectRoot: string;
}

export interface BundlePosterResult {
  js: string;
  html: string;
}

const CLI_PACKAGE_NAME = '@camp-dev/shaders-cli';

const HARNESS_CANDIDATES = ['dist/harness', 'src/harness'];

let harnessDirPromise: Promise<string> | undefined;

function locateHarnessDir(): Promise<string> {
  harnessDirPromise ??= resolveHarnessDir(fileURLToPath(import.meta.url));

  return harnessDirPromise;
}

export async function resolveHarnessDir(fromFile: string): Promise<string> {
  for (const dir of ancestorDirs(dirname(fromFile))) {
    if ((await readPackageName(dir)) !== CLI_PACKAGE_NAME) continue;

    const harnessDir = await findHarnessIn(dir);

    if (harnessDir !== undefined) return harnessDir;
    throw new Error(
      `Found ${CLI_PACKAGE_NAME} at ${dir} but neither dist/harness nor src/harness contains index.html`,
    );
  }
  throw new Error(`Could not locate ${CLI_PACKAGE_NAME} package root from ${fromFile}`);
}

export function* ancestorDirs(startDir: string): Generator<string> {
  let dir = startDir;

  for (;;) {
    yield dir;
    const parent = dirname(dir);

    if (parent === dir) return;
    dir = parent;
  }
}

async function readPackageName(dir: string): Promise<string | undefined> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(dir, 'package.json'), 'utf-8'));
    const packageJson = (typeof parsed === 'object' && parsed !== null ? parsed : {}) as {
      name?: string;
    };

    return packageJson.name;
  } catch {
    return undefined;
  }
}

async function findHarnessIn(packageRoot: string): Promise<string | undefined> {
  for (const candidate of HARNESS_CANDIDATES) {
    const harnessPath = join(packageRoot, candidate);

    if (await fileExists(join(harnessPath, 'index.html'))) return harnessPath;
  }

  return undefined;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);

    return true;
  } catch {
    return false;
  }
}

const ENGINE_IMPORT = /^@camp-dev\/shaders$/;

const FROM_SCENE = Symbol('fromScene');

function engineFromScene(harnessDir: string, scenePath: string): Plugin {
  return {
    name: 'engine-from-scene',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: ENGINE_IMPORT }, async (args) => {
        if (args.pluginData === FROM_SCENE || !args.importer.startsWith(harnessDir + sep)) {
          return undefined;
        }
        const resolved = await pluginBuild.resolve(args.path, {
          kind: args.kind,
          importer: scenePath,
          resolveDir: dirname(scenePath),
          pluginData: FROM_SCENE,
        });

        return resolved.errors.length > 0 ? undefined : resolved;
      });
    },
  };
}

export async function bundlePoster(opts: BundlePosterOpts): Promise<BundlePosterResult> {
  const harnessDir = await locateHarnessDir();
  const harnessEntry = join(harnessDir, 'index.tsx');
  const result = await build({
    entryPoints: [harnessEntry],
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    jsx: 'automatic',
    loader: {
      '.tsx': 'tsx',
      '.ts': 'ts',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.jpeg': 'dataurl',
      '.webp': 'dataurl',
    },
    absWorkingDir: opts.projectRoot,
    nodePaths: [join(opts.projectRoot, 'node_modules')],
    define: {
      __SHADERS_USER_MODULE_PATH: JSON.stringify(opts.from),
      __SHADERS_EXPORT_NAME: JSON.stringify(opts.exportName),
    },
    plugins: [engineFromScene(harnessDir, opts.from)],
    write: false,
    sourcemap: 'inline',
    logLevel: 'silent',
  });

  const indexOutput =
    result.outputFiles.find((outputFile) => outputFile.path.endsWith('index.js')) ??
    result.outputFiles[0];

  if (!indexOutput) throw new Error('bundlePoster: esbuild produced no output');
  const html = await readFile(join(harnessDir, 'index.html'), 'utf-8');

  return { js: indexOutput.text, html };
}
