import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Architecture guard: sim/ and core/ stay pure (see docs/specs/architecture.md)
    files: ['src/sim/**', 'src/core/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@/render/*', '@/ui/*', '@/input/*', '@/game/*', 'preact*'] }],
      'no-restricted-globals': ['error', 'window', 'document'],
    },
  },
);
