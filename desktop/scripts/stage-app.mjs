import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const STAGE_DIR = path.resolve(__dirname, '..', 'app');

const WORKSPACE_ROOTS = ['packages/shared', 'server', 'desktop'];

function copyDir(src, dst) {
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required source directory: ${src}`);
  }
  fs.cpSync(src, dst, {
    recursive: true,
    dereference: true,
    filter: (sourcePath) => {
      const base = path.basename(sourcePath);
      if (base === '__tests__' || base === '.cache') return false;
      if (base.endsWith('.map') || base.endsWith('.test.ts') || base.endsWith('.test.js')) return false;
      return true;
    }
  });
}

function resolveLockEntry(pkgs, depName, fromKey) {
  let dir = fromKey;
  while (true) {
    const candidate = dir ? `${dir}/node_modules/${depName}` : `node_modules/${depName}`;
    if (pkgs[candidate]) return candidate;
    if (!dir) return null;
    const idx = dir.lastIndexOf('/');
    dir = idx === -1 ? '' : dir.slice(0, idx);
  }
}

function collectRuntimePackages(lock) {
  const pkgs = lock.packages ?? {};
  const queue = [...WORKSPACE_ROOTS];
  const seen = new Set();
  const topLevel = new Set();
  const nestedWorkspaceCopies = [];

  while (queue.length > 0) {
    const key = queue.shift();
    if (seen.has(key)) continue;
    seen.add(key);

    const entry = pkgs[key];
    if (!entry) continue;
    if (entry.link && entry.resolved) {
      queue.push(entry.resolved);
      continue;
    }

    if (key.startsWith('node_modules/')) {
      const rest = key.slice('node_modules/'.length);
      const parts = rest.split('/');
      const top = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
      if (!top.startsWith('@kladde/')) {
        topLevel.add(top);
      }
    } else if (key.includes('/node_modules/')) {
      // Non-hoisted dependency living inside a workspace package (e.g. server/node_modules/foo)
      const [wsPrefix] = key.split('/node_modules/');
      if (WORKSPACE_ROOTS.includes(wsPrefix)) {
        nestedWorkspaceCopies.push(key);
      }
    }

    const deps = { ...(entry.dependencies ?? {}), ...(entry.optionalDependencies ?? {}) };
    for (const depName of Object.keys(deps)) {
      const found = resolveLockEntry(pkgs, depName, key);
      if (found) queue.push(found);
    }
  }

  return {
    topLevel: [...topLevel].sort(),
    nestedWorkspaceCopies: [...new Set(nestedWorkspaceCopies)].sort()
  };
}

function main() {
  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf-8'));
  const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package-lock.json'), 'utf-8'));
  const { topLevel, nestedWorkspaceCopies } = collectRuntimePackages(lock);

  // Clean previous staging directory
  fs.rmSync(STAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGE_DIR, { recursive: true });

  // Copy compiled app assets & workspaces
  copyDir(path.join(REPO_ROOT, 'desktop', 'dist'), path.join(STAGE_DIR, 'desktop', 'dist'));
  copyDir(path.join(REPO_ROOT, 'desktop', 'assets'), path.join(STAGE_DIR, 'desktop', 'assets'));
  copyDir(path.join(REPO_ROOT, 'client', 'dist'), path.join(STAGE_DIR, 'client', 'dist'));
  copyDir(path.join(REPO_ROOT, 'server', 'dist'), path.join(STAGE_DIR, 'server', 'dist'));
  fs.copyFileSync(
    path.join(REPO_ROOT, 'server', 'package.json'),
    path.join(STAGE_DIR, 'server', 'package.json')
  );
  copyDir(path.join(REPO_ROOT, 'packages', 'shared', 'dist'), path.join(STAGE_DIR, 'packages', 'shared', 'dist'));
  fs.copyFileSync(
    path.join(REPO_ROOT, 'packages', 'shared', 'package.json'),
    path.join(STAGE_DIR, 'packages', 'shared', 'package.json')
  );

  // Materialize @kladde/shared as a real directory inside node_modules (no broken symlink in asar)
  const sharedTarget = path.join(STAGE_DIR, 'node_modules', '@kladde', 'shared');
  fs.mkdirSync(sharedTarget, { recursive: true });
  copyDir(path.join(REPO_ROOT, 'packages', 'shared', 'dist'), path.join(sharedTarget, 'dist'));
  fs.copyFileSync(
    path.join(REPO_ROOT, 'packages', 'shared', 'package.json'),
    path.join(sharedTarget, 'package.json')
  );

  // Copy exact transitive runtime node_modules packages and record their versions in dependencies
  // so electron-builder packs every runtime module into app.asar instead of pruning them.
  const runtimeDependencies = {};
  let copiedCount = 0;
  for (const pkgName of topLevel) {
    const src = path.join(REPO_ROOT, 'node_modules', pkgName);
    if (!fs.existsSync(src)) {
      console.warn(`[stage-app] Skipping missing optional/hoisted package: ${pkgName}`);
      continue;
    }
    const dst = path.join(STAGE_DIR, 'node_modules', pkgName);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    copyDir(src, dst);
    const depPkgPath = path.join(src, 'package.json');
    if (fs.existsSync(depPkgPath)) {
      const depPkg = JSON.parse(fs.readFileSync(depPkgPath, 'utf-8'));
      if (depPkg.version) {
        runtimeDependencies[pkgName] = depPkg.version;
      }
    }
    copiedCount++;
  }

  for (const relKey of nestedWorkspaceCopies) {
    const src = path.join(REPO_ROOT, relKey);
    if (!fs.existsSync(src)) continue;
    const dst = path.join(STAGE_DIR, relKey);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    copyDir(src, dst);
    copiedCount++;
  }

  // Write minimal runtime package.json with full runtime dependencies map for electron-builder
  const stagePkg = {
    name: 'kladde',
    productName: 'Kladde',
    version: rootPkg.version,
    description: rootPkg.description,
    author: rootPkg.author ?? 'Kladde Contributors <noreply@users.noreply.github.com>',
    homepage: rootPkg.homepage ?? 'https://github.com/Thomas-bent/Kladde',
    type: 'module',
    main: 'desktop/dist/main.js',
    dependencies: {
      '@kladde/shared': rootPkg.version,
      ...runtimeDependencies
    }
  };
  fs.writeFileSync(path.join(STAGE_DIR, 'package.json'), JSON.stringify(stagePkg, null, 2));

  console.log(
    `[stage-app] Staged Kladde v${rootPkg.version} into desktop/app (${copiedCount} runtime packages + @kladde/shared)`
  );
}

main();
