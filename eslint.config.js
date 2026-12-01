// @ts-check
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

// Modules waarmee je naar buiten kunt praten. Verboden in shared en in de core-packages.
const netwerkModules = [
  "http", "https", "http2", "net", "tls", "dgram", "dns",
  "node:http", "node:https", "node:http2", "node:net", "node:tls", "node:dgram", "node:dns",
  "undici", "axios", "node-fetch", "cross-fetch", "got", "ky", "ws",
];

const netwerkGlobals = ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "WebTransport"].map((name) => ({
  name,
  message: "Geen netwerk in shared/core: deze packages moeten volledig offline werken.",
}));

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "models/**", "coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ["packages/shared/**/*.ts", "packages/core/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: netwerkModules.map((name) => ({
            name,
            message: "Geen netwerk in shared/core: deze packages moeten volledig offline werken.",
          })),
        },
      ],
      "no-restricted-globals": ["error", ...netwerkGlobals],
      "no-restricted-properties": [
        "error",
        { object: "navigator", property: "sendBeacon", message: "Geen netwerk in shared/core." },
        { object: "globalThis", property: "fetch", message: "Geen netwerk in shared/core." },
        { object: "window", property: "fetch", message: "Geen netwerk in shared/core." },
      ],
    },
  },
);
