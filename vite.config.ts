import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

const ASSET_DIRS = ['assets', 'resources/data'];

function copyDirRecursive(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function repoAssetsPlugin(): Plugin {
  let rootDir = process.cwd();
  let outDir = 'dist';

  return {
    name: 'fury-fist-repo-assets',
    configResolved(config) {
      rootDir = config.root;
      outDir = config.build.outDir;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url ?? '').split('?')[0];
        const decoded = decodeURIComponent(rawUrl).replace(/^\/+/, '');
        const matches = ASSET_DIRS.some((dir) => decoded === dir || decoded.startsWith(dir + '/'));
        if (!matches) return next();
        const absPath = path.resolve(rootDir, decoded);
        const allowedBase = path.resolve(rootDir);
        if (!absPath.startsWith(allowedBase + path.sep) || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
          return next();
        }
        const stat = fs.statSync(absPath);
        const ext = path.extname(absPath).toLowerCase();
        res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'no-cache');
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          res.end();
          return;
        }
        fs.createReadStream(absPath).pipe(res);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url ?? '').split('?')[0];
        const decoded = decodeURIComponent(rawUrl).replace(/^\/+/, '');
        const matches = ASSET_DIRS.some((dir) => decoded === dir || decoded.startsWith(dir + '/'));
        if (!matches) return next();
        const absPath = path.resolve(rootDir, outDir, decoded);
        if (!absPath.startsWith(path.resolve(rootDir, outDir) + path.sep) || !fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
          return next();
        }
        const stat = fs.statSync(absPath);
        const ext = path.extname(absPath).toLowerCase();
        res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
        res.setHeader('Content-Length', String(stat.size));
        res.setHeader('Accept-Ranges', 'bytes');
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          res.end();
          return;
        }
        fs.createReadStream(absPath).pipe(res);
      });
    },
    closeBundle() {
      for (const dir of ASSET_DIRS) {
        copyDirRecursive(path.resolve(rootDir, dir), path.resolve(rootDir, outDir, dir));
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [repoAssetsPlugin()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/ws': {
        target: 'ws://127.0.0.1:8787',
        ws: true,
      },
    },
    fs: {
      strict: false,
      allow: ['.'],
    },
  },
  build: {
    outDir: 'dist',
    target: 'es2022',
    sourcemap: false,
  },
});
