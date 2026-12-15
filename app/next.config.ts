import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // La app la usa una persona sin perfil técnico: sin el indicador de desarrollo de Next.js.
  devIndicators: false,
  // better-sqlite3 es un módulo nativo: se carga desde node_modules, no se empaqueta.
  // Next escribe un AGENTS.md dentro de app/ al arrancar: no se quiere en el repositorio.
  agentRules: false,
  experimental: { agentUpgrade: false },
  serverExternalPackages: ["better-sqlite3"],
  // La raíz del proyecto es app/ (la que Next ya deducía con su package-lock.json). Fijarla evita que Next busque más
  // arriba y avise de lockfiles sueltos fuera del repositorio (p. ej. un ~/package-lock.json).
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
