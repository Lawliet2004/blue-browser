/**
 * electron-builder configuration.
 *
 * Native modules with .node binaries (better-sqlite3, @lydell/node-pty) must
 * be unpacked from the asar archive — Node can't dlopen() a binary that
 * lives inside a virtual filesystem. `asarUnpack` patterns are matched
 * against the post-pack tree, so node_modules paths are written verbatim.
 */
module.exports = {
  appId: 'local.chrome-clone',
  productName: 'Chrome Clone',
  directories: {
    output: 'release',
  },
  files: ['dist/**/*', 'package.json'],
  publish: {
    provider: 'github',
    owner: 'USER',
    repo: 'chrome-clone',
  },
  asarUnpack: [
    'node_modules/better-sqlite3/**',
    'node_modules/@lydell/node-pty/**',
    'node_modules/@lydell/node-pty-*/**',
    'node_modules/bindings/**',
    'node_modules/file-uri-to-path/**',
  ],
};
