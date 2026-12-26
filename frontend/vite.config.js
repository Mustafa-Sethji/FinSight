import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  // Read only the API port on the Node side. The client uses relative URLs.
  const { FINSIGHT_PORT = "8000" } = loadEnv(mode, root, "FINSIGHT_PORT");
  return {
    plugins: [react()],
    server: {
      host: "127.0.0.1",
      proxy: { "/api": "http://127.0.0.1:" + FINSIGHT_PORT },
    },
  };
});
