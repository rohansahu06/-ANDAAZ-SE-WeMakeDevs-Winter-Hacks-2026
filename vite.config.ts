import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// Editorial/onboarding illustrations registered in CULINARY_IMAGES metadata
// but never rendered by any production UI route or inferRecipeImageKey().
// Kept in src/assets & public/assets/optimized for dev/tests, excluded from dist/.
const UNUSED_PRODUCTION_IMAGE_STEMS = new Set([
  'hero_dadi_kitchen_1797496218739',
  'recording_family_recipe_1797496219360',
]);

function optimizeDistFallbackJpeg(filePath: string): void {
  const tmpOut = `${filePath}.opt.jpg`;
  try {
    execFileSync(
      'convert',
      [
        filePath,
        '-auto-orient',
        '-strip',
        '-resize',
        '800x800>',
        '-sampling-factor',
        '4:2:0',
        '-interlace',
        'Plane',
        '-quality',
        '68',
        tmpOut,
      ],
      { stdio: 'ignore' }
    );
  } catch {
    try {
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-loglevel',
          'error',
          '-i',
          filePath,
          '-vf',
          "scale='min(800,iw)':-2",
          '-q:v',
          '8',
          tmpOut,
        ],
        { stdio: 'ignore' }
      );
    } catch {
      return;
    }
  }

  if (fs.existsSync(tmpOut)) {
    const origSize = fs.statSync(filePath).size;
    const optSize = fs.statSync(tmpOut).size;
    if (optSize > 0 && optSize < origSize) {
      fs.renameSync(tmpOut, filePath);
    } else {
      fs.rmSync(tmpOut, { force: true });
    }
  }
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies actively used src/assets into dist/, omits unused assets from
      // production artifacts, and optimizes fallback JPEGs in dist/ only.
      {
        name: 'optimize-dist-media-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) {
            return;
          }

          const srcImagesDir = path.resolve(rootDir, 'src/assets/images');
          const distImagesDir = path.resolve(distDir, 'src/assets/images');
          if (fs.existsSync(srcImagesDir)) {
            fs.mkdirSync(distImagesDir, { recursive: true });
            for (const entry of fs.readdirSync(srcImagesDir)) {
              const stem = path.parse(entry).name;
              if (UNUSED_PRODUCTION_IMAGE_STEMS.has(stem)) {
                continue;
              }
              const srcFile = path.join(srcImagesDir, entry);
              const dstFile = path.join(distImagesDir, entry);
              if (fs.statSync(srcFile).isFile()) {
                fs.copyFileSync(srcFile, dstFile);
              }
            }
          }

          // Remove unused WebP copies from dist/assets/optimized only
          const distOptimizedDir = path.resolve(distDir, 'assets/optimized');
          if (fs.existsSync(distOptimizedDir)) {
            for (const entry of fs.readdirSync(distOptimizedDir)) {
              for (const unusedStem of UNUSED_PRODUCTION_IMAGE_STEMS) {
                if (entry.startsWith(`${unusedStem}-`)) {
                  fs.rmSync(path.join(distOptimizedDir, entry), { force: true });
                  break;
                }
              }
            }
          }

          // Compress fallback JPEGs inside dist/ only (originals remain untouched)
          for (const dir of [
            path.resolve(distDir, 'assets/aistudio'),
            distImagesDir,
          ]) {
            if (!fs.existsSync(dir)) continue;
            for (const entry of fs.readdirSync(dir)) {
              if (/\.(jpe?g)$/i.test(entry)) {
                optimizeDistFallbackJpeg(path.join(dir, entry));
              }
            }
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'firebase-auth',
                test: /node_modules[\\/]@?firebase[\\/](auth|app|util|component|logger|installations)/,
              },
              {
                name: 'firebase-firestore',
                test: /node_modules[\\/]@?firebase[\\/]firestore|node_modules[\\/]@grpc/,
              },
              {
                name: 'react-vendor',
                test: /node_modules[\\/](react|react-dom|scheduler|lucide-react)/,
              },
            ],
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
