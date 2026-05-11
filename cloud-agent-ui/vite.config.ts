import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** En monorepos npm suele elevar @xyflow/react al node_modules de la raíz; Vite a veces no lo encuentra desde esta carpeta. */
function resolveXyflowReact(): string {
  const local = path.join(__dirname, "node_modules", "@xyflow", "react");
  const root = path.join(__dirname, "..", "node_modules", "@xyflow", "react");
  if (fs.existsSync(path.join(local, "package.json"))) return local;
  if (fs.existsSync(path.join(root, "package.json"))) return root;
  return root;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_DEV_PROXY_TARGET || "http://localhost:4001";

  return {
    plugins: [react()],
    optimizeDeps: {
      include: ["@xyflow/react"],
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "src"),
        "@xyflow/react": resolveXyflowReact(),
      },
    },
    server: {
      port: 5174,
      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
