#!/usr/bin/env node
// Servidor MCP por stdio. Lo lanza Claude en este mismo equipo, por ejemplo:
//   claude mcp add maestria-clips -e MCLIPS_CLAVE=<tu clave> -- node "<carpeta>/cli/mcp.ts"
// Por stdout solo viaja el protocolo MCP: los avisos van a stderr.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { crearApi, ErrorMclips, urlPorDefecto } from './src/api.ts';
import { crearServidorMcp } from './src/servidor-mcp.ts';

try {
  const api = crearApi({ base: urlPorDefecto(process.env), clave: process.env.MCLIPS_CLAVE, quien: 'claude_mcp' });
  await crearServidorMcp(api).connect(new StdioServerTransport());
} catch (e) {
  process.stderr.write(`${e instanceof ErrorMclips ? e.message : 'No se pudo arrancar el MCP de Maestria Clips.'}\n`);
  process.exitCode = 1;
}
