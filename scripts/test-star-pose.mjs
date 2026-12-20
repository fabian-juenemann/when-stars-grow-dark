import { registerHooks } from 'node:module';

const hooks = registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('/saltkit/engine/')) return next(name, context);
    const url = new URL('../../salt-engine/' + name.slice('/saltkit/'.length), import.meta.url);
    return { url: url.href, shortCircuit: true };
  }
});
try {
  const { registerStellarPoseTests } = await import('../../salt-engine/tests/stellar-pose.test.mjs');
  registerStellarPoseTests('App', await import('../src/star-assets.js'));
} finally {
  hooks.deregister();
}
