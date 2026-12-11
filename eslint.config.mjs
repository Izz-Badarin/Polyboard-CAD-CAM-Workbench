import firebaseRulesPlugin from "@firebase/eslint-plugin-security-rules";

export default [
  {
    ignores: ["dist/**/*", ".tmp/**/*", "node_modules/**/*", "src/**/*", "tests/**/*"],
  },
  firebaseRulesPlugin.configs["flat/recommended"],
];
