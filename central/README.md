# Central de Maestria Clips v2 (Supabase)

Esquema, RLS de los 6 roles, Auth, Vault y encargos. Contrato en `specs/002-maestria-clips-v2/contracts/central.md`.

Solo se trabaja contra el **Supabase local** (Docker Desktop). Nunca `supabase link`, `login` ni `db push` desde aquí.

## Uso

```bash
cd central
npm install
supabase start            # levanta el local (puertos 54321–54324)
supabase db reset         # aplica migraciones y semilla
npx vitest run            # pruebas de esquema, RLS y funciones contra el local
bash scripts/tipos.sh     # regenera app/src/lib/central/tipos-db.ts
node scripts/crear-superadmin.ts persona@ejemplo.com   # superadmin y activa (solo local)
supabase stop
```

Semilla (solo local): contraseña `prueba-1234` para todas las personas de `supabase/seed.sql`.
