import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ADMIN, createDatabase, GIESL, JAKUB, MATYAS, VOJTECH } from './database'

let t: Awaited<ReturnType<typeof createDatabase>>

beforeAll(async () => { t = await createDatabase() }, 60_000)

beforeEach(async () => {
  await t.db.exec(`
    delete from public.reservations;
    delete from net.requests;
    delete from vault.decrypted_secrets;
    update public.profiles set active = true;
    update public.gym_settings set max_overlap = 3, max_advance_days = 3, opening_hour = 7, opening_minute = 0,
      closing_hour = 22, closing_minute = 0, slot_minutes = 15, min_duration_minutes = 15, max_duration_minutes = 120;
  `)
})

const count = async (table: string) =>
  (await t.db.query<{ n: number }>(`select count(*)::int as n from ${table}`)).rows[0].n

const firstReservationId = async () =>
  (await t.db.query<{ id: string }>('select id from public.reservations limit 1')).rows[0].id

describe('create_reservation', () => {
  it('vytvoří platnou rezervaci', async () => {
    expect(await t.reserve(JAKUB, '11:45', '12:45')).toBeNull()
    expect(await count('public.reservations')).toBe(1)
  })

  it('pustí nejvýš nastavený počet lidí současně', async () => {
    expect(await t.reserve(JAKUB, '10:00', '11:00')).toBeNull()
    expect(await t.reserve(VOJTECH, '10:15', '11:15')).toBeNull()
    expect(await t.reserve(GIESL, '10:30', '11:30')).toBeNull()
    expect(await t.reserve(MATYAS, '10:00', '10:45')).toMatch(/plný/)
    expect(await t.reserve(MATYAS, '11:00', '12:00')).toBeNull()
  })

  it('nedovolí překryv s vlastní rezervací, navazující ano', async () => {
    expect(await t.reserve(VOJTECH, '12:00', '12:45')).toBeNull()
    expect(await t.reserve(VOJTECH, '11:30', '12:15')).toMatch(/už máš/)
    expect(await t.reserve(VOJTECH, '12:45', '13:00')).toBeNull()
  })

  it('hlídá otevírací dobu, délku a horizont', async () => {
    expect(await t.reserve(JAKUB, '06:45', '07:15')).toMatch(/otevírací dobu/)
    expect(await t.reserve(JAKUB, '21:45', '22:15')).toMatch(/otevírací dobu/)
    expect(await t.reserve(JAKUB, '10:00', '12:15')).toMatch(/Maximální délka/)
    expect(await t.reserve(JAKUB, '10:00', '10:00')).toMatch(/Neplatný/)
    expect(await t.reserve(JAKUB, '10:00', '11:00', 2)).toBeNull()
    expect(await t.reserve(JAKUB, '10:00', '11:00', 3)).toMatch(/maximálně 3/)
    expect(await t.reserve(JAKUB, '10:00', '11:00', -1)).toMatch(/minulosti/)
  })

  it('odmítne dnešní čas, který už uplynul', async () => {
    await t.db.exec('update public.gym_settings set opening_hour = 0')
    expect(await t.reserve(JAKUB, '00:00', '00:15', 0)).toMatch(/minulosti/)
  })

  it('odmítne deaktivovaného uživatele', async () => {
    await t.db.query('update public.profiles set active = false where id = $1', [JAKUB])
    expect(await t.reserve(JAKUB, '10:00', '11:00')).toMatch(/deaktivován/)
  })

  it('zarovnává sloty od otevírací doby, stejně jako kalendář', async () => {
    await t.db.exec('update public.gym_settings set opening_minute = 30, slot_minutes = 45, min_duration_minutes = 45')
    expect(await t.reserve(JAKUB, '08:15', '09:00')).toBeNull()
    expect(await t.reserve(JAKUB, '10:00', '10:45')).toMatch(/zarovnaný/)
  })

  it('zvládne rezervaci do půlnoci', async () => {
    await t.db.exec(`update public.gym_settings set closing_hour = 24`)
    expect(await t.reserve(JAKUB, '23:00', '24:00')).toBeNull()
  })
})

describe('oprávnění', () => {
  it('uživatel si změní jméno, ale ne roli ani aktivitu', async () => {
    await t.as(JAKUB, `update public.profiles set display_name = 'Kuba' where id = $1`, [JAKUB])
    await expect(t.as(JAKUB, `update public.profiles set role = 'admin' where id = $1`, [JAKUB])).rejects.toThrow()
    await expect(t.as(JAKUB, `update public.profiles set active = false where id = $1`, [JAKUB])).rejects.toThrow()
    const { rows } = await t.db.query('select display_name, role, active from public.profiles where id = $1', [JAKUB])
    expect(rows[0]).toEqual({ display_name: 'Kuba', role: 'user', active: true })
  })

  it('admin může uživatele deaktivovat', async () => {
    await t.as(ADMIN, 'update public.profiles set active = false where id = $1', [JAKUB])
    const { rows } = await t.db.query('select active from public.profiles where id = $1', [JAKUB])
    expect(rows[0]).toEqual({ active: false })
  })

  it('rezervaci nejde vložit mimo create_reservation', async () => {
    await expect(
      t.as(JAKUB, `insert into public.reservations (user_id, date, start_time, end_time) values ($1, '2099-01-01', '03:00', '04:00')`, [JAKUB]),
    ).rejects.toThrow()
  })

  it('uživatel zruší svou rezervaci, cizí ne', async () => {
    await t.reserve(JAKUB, '10:00', '11:00')
    await t.as(VOJTECH, 'delete from public.reservations')
    expect(await count('public.reservations')).toBe(1)
    await t.as(JAKUB, 'delete from public.reservations')
    expect(await count('public.reservations')).toBe(0)
  })

  it.each([['nepřihlášený', null], ['běžný uživatel', VOJTECH]])('%s nemůže volat admin funkce', async (_, who) => {
    await t.reserve(JAKUB, '10:00', '11:00')
    const id = await firstReservationId()
    await expect(t.as(who, 'select public.admin_cancel_reservation($1)', [id])).rejects.toThrow()
    await expect(t.as(who, 'select public.admin_delete_user($1)', [JAKUB])).rejects.toThrow()
    expect(await count('public.reservations')).toBe(1)
  })
})

describe('admin', () => {
  it('zruší cizí rezervaci a odešle upozornění', async () => {
    await t.db.exec(`insert into vault.decrypted_secrets values ('project_url', 'https://x.test'), ('service_role_key', 'k')`)
    await t.reserve(JAKUB, '10:00', '11:00')
    await t.as(ADMIN, 'select public.admin_cancel_reservation($1)', [await firstReservationId()])
    expect(await count('public.reservations')).toBe(0)
    const { rows } = await t.db.query<{ url: string }>('select url from net.requests')
    expect(rows).toEqual([{ url: 'https://x.test/functions/v1/notify-cancellation' }])
  })

  it('zruší rezervaci i bez nastavených e-mailů', async () => {
    await t.reserve(JAKUB, '10:00', '11:00')
    await t.as(ADMIN, 'select public.admin_cancel_reservation($1)', [await firstReservationId()])
    expect(await count('public.reservations')).toBe(0)
  })

  it('smaže i uživatele, který vytvořil pozvánku', async () => {
    await t.db.query(`insert into public.invite_tokens (expires_at, created_by) values (now(), $1)`, [MATYAS])
    await t.as(ADMIN, 'select public.admin_delete_user($1)', [MATYAS])
    const { rows } = await t.db.query('select 1 from auth.users where id = $1', [MATYAS])
    expect(rows).toHaveLength(0)
    expect(await count('public.invite_tokens')).toBe(1)
  })

  it('neuloží nastavení, které by rozbilo kalendář', async () => {
    await expect(t.as(ADMIN, 'update public.gym_settings set slot_minutes = 0')).rejects.toThrow()
    await expect(t.as(ADMIN, 'update public.gym_settings set closing_hour = 5')).rejects.toThrow()
    await t.as(ADMIN, 'update public.gym_settings set max_overlap = 5')
  })
})
