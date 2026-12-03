import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "LEONIDA_");
  const port = Number(env.LEONIDA_PORT || 8765);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("LEONIDA_PORT deve estar entre 1024 e 65535.");
  return { server: { host: "127.0.0.1", proxy: { "/api": `http://127.0.0.1:${port}` } } };
});
