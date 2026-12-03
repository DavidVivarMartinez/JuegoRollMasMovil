import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import basicSsl from "@vitejs/plugin-basic-ssl";

// El servidor de desarrollo va por HTTPS con certificado autofirmado: los móviles necesitan un origen seguro
// para Wake Lock (pantalla encendida), instalación como app y, más adelante, Web Push.
// `npm run dev:http` (modo "http") lo desactiva si el certificado da problemas.
// Las llamadas a /api se reenvían a la API local (npm run api), así que los móviles solo necesitan la IP del PC.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "http" ? [] : [basicSsl()])],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: "http://localhost:8090", xfwd: true },
    },
  },
}));
