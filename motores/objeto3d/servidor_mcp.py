"""Servidor MCP de Blender SIN ventana (2026-12-14). Se ejecuta DENTRO de Blender:

    Blender -b --factory-startup --python servidor_mcp.py -- <puerto>

El complemento «MCP for Blender» solo arranca su servidor con la ventana abierta: en segundo plano no corren los
temporizadores de Blender que ejecutan las órdenes (`_drain_command_queue`). Aquí se monta el mismo servidor del
complemento (mismo protocolo, solo en 127.0.0.1) y el bucle principal ejecuta esa cola él mismo. Así la conexión MCP
funciona sin tener Blender abierto. Lo arranca y lo para la app (lib/blender.ts).
"""
import socket
import sys
import threading
import time

import addon_utils
import bpy  # noqa: F401  (el complemento lo necesita cargado)

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
PUERTO = int(args[0]) if args else 9876

addon_utils.enable("blender_mcp", default_set=False)
import blender_mcp  # noqa: E402

servidor = blender_mcp.BlenderMCPServer(host="127.0.0.1", port=PUERTO)
servidor.running = True
escucha = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
escucha.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
escucha.bind(("127.0.0.1", PUERTO))
escucha.listen(5)
servidor.socket = escucha
threading.Thread(target=servidor._server_loop, args=(escucha,), daemon=True).start()
print(f"MCLIPS_BLENDER_MCP_LISTO {PUERTO}", flush=True)

while servidor.running:
    servidor._drain_command_queue()
    time.sleep(0.03)
