import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'node_modules/**/*',
      'coverage/**/*',
      'server.js',
      'src/**/*',
      'server/**/*',
      'tests/**/*',
      'server.ts',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
