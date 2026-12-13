// ESLint relit le code JavaScript de l'outil sans le lancer : variables oubliées ou mal écrites, code jamais atteint.
// Règles recommandées d'ESLint, pour un script Node.js en CommonJS (require).
import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import globals from "globals";

export default defineConfig([
  {
    files: ["outils/**/*.js"],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "commonjs",
      // le navigateur aussi : les fonctions passées à page.evaluate() tournent dans la page (document, window)
      globals: { ...globals.node, ...globals.browser },
    },
  },
]);
