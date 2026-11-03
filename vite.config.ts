/**
 * Configuração do Vite (https://vite.dev/config/): servidor de desenvolvimento
 * aberto na rede local e /api encaminhado ao backend FastAPI na porta 8000.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local", "localhost", "127.0.0.1"],
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  plugins: [react()],
});
