const esbuild = require('esbuild');
const { nodeExternalsPlugin } = require('esbuild-node-externals');
const path = require('path');

// Build configuration for production-grade builds
const buildConfig = {
  entryPoints: ['./src/app.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  outdir: 'dist',
  format: 'cjs',
  sourcemap: false,  // Disable for faster builds
  minify: false,      // Disable for faster builds
  splitting: false,
  keepNames: true,
  resolveExtensions: ['.ts', '.js', '.json'],
  plugins: [nodeExternalsPlugin()],  // Automatically external all node_modules
  loader: {
    '.ts': 'ts',
    '.json': 'json'
  },
  define: {
    'process.env.NODE_ENV': `"${process.env.NODE_ENV || 'development'}"`
  },
  metafile: false,  // Disable for faster builds
  logLevel: 'error'  // Only show errors for faster builds
};

// Build function with error handling
async function build() {
  console.log('⚡ Building Voice Podcast AI Backend...');

  try {
    // Run esbuild
    await esbuild.build(buildConfig);
    console.log('✅ Build complete!');

  } catch (error) {
    console.error('❌ Build failed:', error);
    process.exit(1);
  }
}

// Watch mode for development
async function watch() {
  console.log('👀 Starting watch mode...');

  const context = await esbuild.context({
    ...buildConfig,
    minify: false,
    sourcemap: 'inline'
  });

  await context.watch();
  console.log('🔄 Watching for changes...');
}

// Run build or watch based on arguments
if (process.argv.includes('--watch')) {
  watch();
} else {
  build();
}

module.exports = { buildConfig, build };
