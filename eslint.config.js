import tseslint from 'typescript-eslint'
import js from '@eslint/js'
import hooks from 'eslint-plugin-react-hooks'
export default tseslint.config(
  { ignores: ['dist/**', 'android-app/**/build/**', '.tmp/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  {
    files: ['scripts/*.mjs'],
    languageOptions: {
      globals: {
        performance: 'readonly',
        console: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        sessionStorage: 'readonly',
        caches: 'readonly',
      },
    },
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{tsx,ts}'],
    plugins: { 'react-hooks': hooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
)
