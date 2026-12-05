import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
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
    files: ['packages/sim/src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded streams in core/rng.ts.' },
        { object: 'Date', property: 'now', message: 'The engine never reads a clock; time is MonthIndex.' },
        { object: 'performance', property: 'now', message: 'Profiling clocks are supplied by the host (TickRunnerOptions.clock).' },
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
);
