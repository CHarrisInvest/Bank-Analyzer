import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', 'apps/web/e2e/.dist/**', 'apps/web/e2e/.results/**'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      eqeqeq: ['error', 'always'],
    },
  },
  {
    // Determinism (CLAUDE.md §2.4): the engine draws only from core/rng.ts and never reads a clock.
    // The invented data sets that tests start games from are held to the same rule: a pinned game is only as repeatable as its starting data.
    files: ['packages/sim/src/**/*.ts', 'packages/sim/test/*-fixture.ts', 'apps/web/test/fixture-data.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded streams in core/rng.ts.' },
        { object: 'Date', property: 'now', message: 'The engine never reads a clock; time is MonthIndex.' },
        { object: 'performance', property: 'now', message: 'Profiling clocks are supplied by the host (TickRunnerOptions.clock).' },
        ...['pow', 'exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'cbrt', 'hypot'].map((property) => ({
          object: 'Math',
          property,
          message: 'Results differ between JavaScript engines; use core/dmath.ts.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date']", message: 'The engine never reads a clock; time is MonthIndex.' },
        { selector: "BinaryExpression[operator='**']", message: 'Results differ between JavaScript engines; use pow from core/dmath.ts.' },
        { selector: "AssignmentExpression[operator='**=']", message: 'Results differ between JavaScript engines; use pow from core/dmath.ts.' },
        { selector: 'ForInStatement', message: 'for…in order is not guaranteed for every key; iterate arrays or sorted keys.' },
      ],
    },
  },
  {
    files: ['packages/ui/**/*.{ts,tsx}', 'apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
);
