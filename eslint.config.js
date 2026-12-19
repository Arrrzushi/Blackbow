const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  { ignores: ['dist/*', 'public/*', '.expo/*', 'ios/*', 'android/*', '**/.wrangler/**'] },
  {
    // Built into the Workers runtime, so there is no file to find.
    files: ['server/src/*.ts'],
    rules: { 'import/no-unresolved': ['error', { ignore: ['^cloudflare:'] }] },
  },
  {
    // Worklets are compiled into plain bindings that capture what they call, so
    // a worklet has to come after everything it uses. Hoisting does not apply.
    files: ['src/ribbon/*.ts', 'src/stage/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-use-before-define': ['error', { functions: true, variables: false }] },
  },
  {
    // Shared values are written from worklets on purpose. The compiler rules
    // only know React state, and read each write as a mutation during render.
    files: ['src/stage/ribbon-stage.tsx', 'src/wrap/time-tape.tsx'],
    rules: { 'react-hooks/immutability': 'off', 'react-hooks/refs': 'off' },
  },
];
