-- Migración 0002 · rol de la clave de CLI/MCP. En la v1 todas son super_admin; los roles limitados llegan en la v2.
ALTER TABLE clave_cli ADD COLUMN rol TEXT NOT NULL DEFAULT 'super_admin';
