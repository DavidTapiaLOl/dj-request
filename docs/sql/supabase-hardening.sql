-- Endurecimiento de Supabase para DJ Requests.
-- Ejecutar como propietario de las tablas (por ejemplo, el rol `postgres`)
-- desde el SQL Editor de Supabase, después de revisar el resultado.
--
-- Objetivo: la API accede a PostgreSQL por conexión directa con su rol de
-- aplicación; los roles de la Data API (`anon`, `authenticated`) no deben
-- poder leer ni escribir el esquema `public`. El bucket de fotos es privado
-- y solo el backend lo usa con `service_role`.
--
-- No ejecutar a ciegas: revisar primero los grants y políticas existentes.
-- Este script no crea tablas ni modifica migraciones de EF Core.

-- 1. Diagnóstico previo (ejecutar y revisar antes del bloque principal).
-- select grantee, privilege_type
-- from information_schema.role_table_grants
-- where table_schema = 'public'
--   and grantee in ('anon', 'authenticated');
--
-- select schemaname, tablename, policyname, roles, cmd
-- from pg_policies
-- where schemaname in ('public', 'storage');

begin;

-- 2. Quitar acceso de la Data API al esquema public.
revoke all on schema public from anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- 3. Evitar que futuras tablas/objetos vuelvan a conceder acceso por defecto.
--    Ajustar `postgres` si las migraciones se ejecutan con otro rol propietario.
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on functions from anon, authenticated;

-- 4. Bucket privado para fotos procesadas por el backend.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 5. No crear políticas para `anon` ni `authenticated` sobre storage.objects.
--    El backend sube, lee y borra con `service_role`; el bucket no es público.
--    Si existieran políticas antiguas que concedan acceso, revisarlas y
--    eliminarlas explícitamente después de confirmar sus nombres:
--    drop policy if exists "<nombre>" on storage.objects;

commit;

-- 6. Verificación posterior.
-- Debe devolver 0 filas para `anon` y `authenticated`:
-- select grantee, privilege_type
-- from information_schema.role_table_grants
-- where table_schema = 'public'
--   and grantee in ('anon', 'authenticated');
--
-- Debe devolver `public = false`:
-- select id, name, public from storage.buckets where id = 'profile-photos';
