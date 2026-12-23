import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const MIGRATIONS_DIR = join(import.meta.dirname, '../migrations')

/** Minimum toho, co v produkci dodává Supabase a na co se migrace spoléhají. */
const SUPABASE_STUB = `
  create role anon;
  create role authenticated;
  create schema auth;
  create schema net;
  create schema vault;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table vault.decrypted_secrets (name text, decrypted_secret text);
  create table net.requests (url text, headers jsonb, body jsonb);
  create function net.http_post(url text, headers jsonb, body jsonb) returns void language sql as
    $$ insert into net.requests values (url, headers, body) $$;
  create publication supabase_realtime;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`

export const ADMIN = '00000000-0000-0000-0000-00000000000a'
export const JAKUB = '00000000-0000-0000-0000-000000000001'
export const VOJTECH = '00000000-0000-0000-0000-000000000002'
export const GIESL = '00000000-0000-0000-0000-000000000003'
export const MATYAS = '00000000-0000-0000-0000-000000000004'

export async function createDatabase() {
  const db = new PGlite()
  await db.exec(SUPABASE_STUB)
  // 009 jen zapíná pg_net, který PGlite nemá; nahrazuje ho schéma net výše.
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f !== '009_enable_pg_net.sql').sort()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), 'utf8'))
  }
  const { rows: [invite] } = await db.query<{ token: string }>(
    `insert into public.invite_tokens (expires_at) values (now() + interval '1 day') returning token`)
  for (const [id, name] of [[ADMIN, 'Admin'], [JAKUB, 'Jakub'], [VOJTECH, 'Vojtěch'], [GIESL, 'Giesl'], [MATYAS, 'Matyas']]) {
    await db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
      id, `${id}@example.com`, { display_name: name, invite_token: invite.token },
    ])
  }
  await db.exec('delete from public.invite_tokens')
  // Stejný postup jako v README: první admin se nastavuje ručně v SQL Editoru.
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [ADMIN])

  /** Spustí dotaz jako přihlášený uživatel, null = nepřihlášený návštěvník. */
  const as = async <T = Record<string, unknown>>(userId: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query(`select set_config('test.uid', $1, true)`, [userId ?? ''])
      await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
      return (await tx.query<T>(sql, params)).rows
    })

  /** Vrátí text chyby, nebo null při úspěchu. days = za kolik dní od dneška v Praze. */
  const reserve = async (userId: string, start: string, end: string, days = 1) => {
    const [row] = await as<{ r: { error?: string } }>(
      userId,
      `select public.create_reservation((now() at time zone 'Europe/Prague')::date + $1::int, $2::time, $3::time) as r`,
      [days, start, end],
    )
    return row.r.error ?? null
  }

  return { db, as, reserve }
}
