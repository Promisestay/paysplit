import { FlatCompat } from "@eslint/eslintrc";
import { dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
      "src/lib/api/openapi.generated.ts",
    ],
  },
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXElement > JSXExpressionContainer > MemberExpression[property.name=/^(destination|source|category)$/]",
          message:
            "Pass entity objects through formatDestination, formatSource, or formatCategory instead of rendering them directly in JSX.",
        },
      ],
    },
  },
];

export default eslintConfig;
