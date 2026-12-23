import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ADMIN, createDatabase, GIESL, JAKUB, MATYAS, VOJTECH } from './database'

let t: Awaited<ReturnType<typeof createDatabase>>

beforeAll(async () => { t = await createDatabase() }, 60_000)

beforeEach(async () => {
  await t.db.exec(`
    delete from public.reservations;
    delete from public.gym_closures;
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
    await expect(t.as(who, `select public.send_cancellation_email('{}')`)).rejects.toThrow()
    expect(await count('public.reservations')).toBe(1)
  })
})

describe('registrace', () => {
  const NEW = '00000000-0000-0000-0000-0000000000ff'
  const createInvite = async (validFor: string) =>
    (await t.db.query<{ token: string }>(
      'insert into public.invite_tokens (expires_at) values (now() + $1::interval) returning token', [validFor],
    )).rows[0].token
  const signUp = (meta: object) =>
    t.db.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [NEW, 'novy@example.com', meta])

  beforeEach(async () => {
    await t.db.query('delete from auth.users where id = $1', [NEW])
    await t.db.exec('delete from public.invite_tokens')
  })

  it('s platnou pozvánkou vytvoří běžného uživatele', async () => {
    await signUp({ display_name: ' Nový ', role: 'admin', invite_token: await createInvite('1 hour') })
    const { rows } = await t.db.query('select display_name, role from public.profiles where id = $1', [NEW])
    expect(rows).toEqual([{ display_name: 'Nový', role: 'user' }])
    await t.db.query('delete from auth.users where id = $1', [NEW])
  })

  it('bez pozvánky, s vymyšlenou nebo prošlou účet nevznikne', async () => {
    const expired = await createInvite('-1 hour')
    for (const meta of [{}, { invite_token: 'nesmysl' }, { invite_token: NEW }, { invite_token: expired }]) {
      await expect(signUp(meta)).rejects.toThrow(/platnou pozvánku/)
    }
    expect((await t.db.query('select 1 from auth.users where id = $1', [NEW])).rows).toHaveLength(0)
  })

  it('pozvánku jde ověřit, ale nejde vypsat', async () => {
    const valid = await createInvite('1 hour')
    const expired = await createInvite('-1 hour')
    const check = async (token: string) =>
      (await t.as<{ r: boolean }>(null, 'select public.check_invite($1) as r', [token]))[0].r
    expect(await check(valid)).toBe(true)
    expect(await check(expired)).toBe(false)
    await expect(t.as(null, 'select * from public.invite_tokens')).rejects.toThrow(/permission denied/)
    expect(await t.as(JAKUB, 'select * from public.invite_tokens')).toHaveLength(0)
    expect(await t.as(ADMIN, 'select * from public.invite_tokens')).toHaveLength(2)
  })
})

describe('soukromí', () => {
  it('e-maily ostatních vidí jen admin', async () => {
    await expect(t.as(JAKUB, 'select email from public.profiles')).rejects.toThrow(/permission denied/)
    await expect(t.as(JAKUB, 'select * from public.admin_list_users()')).rejects.toThrow(/pouze admin/)
    expect(await t.as(JAKUB, 'select id, display_name, role, active from public.profiles')).not.toHaveLength(0)
    expect(await t.as(ADMIN, 'select email from public.admin_list_users()')).toContainEqual({ email: `${JAKUB}@example.com` })
  })

  it.each(['profiles', 'reservations', 'invite_tokens', 'gym_settings', 'gym_closures'])('nepřihlášený nepřečte %s', async (table) => {
    await expect(t.as(null, `select * from public.${table}`)).rejects.toThrow(/permission denied/)
  })

  it('nepřihlášený přečte health_check, který udržuje projekt aktivní', async () => {
    expect(await t.as(null, 'select * from public.health_check')).toHaveLength(1)
  })

  it('jméno nesmí být prázdné ani příliš dlouhé', async () => {
    const rename = (name: string) => t.as(JAKUB, 'update public.profiles set display_name = $1 where id = $2', [name, JAKUB])
    await expect(rename('  ')).rejects.toThrow()
    await expect(rename('x'.repeat(41))).rejects.toThrow()
  })
})

describe('admin', () => {
  it('zruší cizí rezervaci a odešle upozornění', async () => {
    await t.db.exec(`insert into vault.decrypted_secrets values ('project_url', 'https://x.test'), ('notify_secret', 'k')`)
    await t.reserve(JAKUB, '10:00', '11:00')
    await t.as(ADMIN, 'select public.admin_cancel_reservation($1)', [await firstReservationId()])
    expect(await count('public.reservations')).toBe(0)
    const { rows } = await t.db.query('select url, headers, body from net.requests')
    expect(rows).toMatchObject([{
      url: 'https://x.test/functions/v1/notify-cancellation',
      headers: { Authorization: 'Bearer k' },
      body: { email: `${JAKUB}@example.com`, start_time: '10:00:00', end_time: '11:00:00' },
    }])
  })

  it('zruší rezervaci i bez nastavených e-mailů', async () => {
    await t.reserve(JAKUB, '10:00', '11:00')
    await t.as(ADMIN, 'select public.admin_cancel_reservation($1)', [await firstReservationId()])
    expect(await count('public.reservations')).toBe(0)
  })

  it('smaže i uživatele, který vytvořil pozvánku', async () => {
    await t.db.exec('delete from public.invite_tokens')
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

describe('zavřené dny', () => {
  type CloseResult = {
    needs_confirmation: boolean
    reservations?: { id: string; display_name: string }[]
    cancelled?: number
    customers?: number
    emails?: number
  }
  const day = (offset: number) => `(now() at time zone 'Europe/Prague')::date + ${offset}`
  const close = async (who: string | null, from: number, to: number, reason: string | null = null, confirmed: string[] = []) => {
    const [row] = await t.as<{ r: CloseResult }>(
      who, `select public.admin_close_days(${day(from)}, ${day(to)}, $1, $2) as r`, [reason, confirmed],
    )
    return row.r
  }
  const setUpEmails = () =>
    t.db.exec(`insert into vault.decrypted_secrets values ('project_url', 'https://x.test'), ('notify_secret', 'k')`)

  it('na zavřený den nejde rezervovat, po otevření zase ano', async () => {
    expect(await close(ADMIN, 1, 1)).toEqual({ needs_confirmation: false, cancelled: 0, customers: 0, emails: 0 })
    await expect(t.reserve(JAKUB, '10:00', '11:00', 1)).rejects.toThrow(/zavřená/)
    expect(await t.reserve(JAKUB, '10:00', '11:00', 2)).toBeNull()

    await t.as(ADMIN, `delete from public.gym_closures where date = ${day(1)}`)
    expect(await t.reserve(JAKUB, '10:00', '11:00', 1)).toBeNull()
  })

  it('bez potvrzení jen vypíše dotčené rezervace a nic nezmění', async () => {
    await setUpEmails()
    await t.reserve(VOJTECH, '10:00', '11:00', 1)
    const result = await close(ADMIN, 1, 2)
    expect(result.needs_confirmation).toBe(true)
    expect(result.reservations).toMatchObject([{ display_name: 'Vojtěch' }])
    expect(await count('public.reservations')).toBe(1)
    expect(await count('public.gym_closures')).toBe(0)
    expect(await count('net.requests')).toBe(0)
  })

  it('po potvrzení smaže rezervace a pošle každému jeden e-mail s důvodem', async () => {
    await setUpEmails()
    await t.reserve(JAKUB, '10:00', '11:00', 1)
    await t.reserve(JAKUB, '10:00', '11:00', 2)
    await t.reserve(VOJTECH, '10:00', '11:00', 1)
    const ids = (await close(ADMIN, 1, 2)).reservations!.map((r) => r.id)

    expect(await close(ADMIN, 1, 2, 'Malování', ids)).toEqual({ needs_confirmation: false, cancelled: 3, customers: 2, emails: 2 })
    expect(await count('public.reservations')).toBe(0)
    expect(await count('public.gym_closures')).toBe(2)

    const { rows } = await t.db.query<{ body: { kind: string; email: string; reason: string; reservations: unknown[] } }>(
      `select body from net.requests order by body->>'email'`,
    )
    expect(rows.map((r) => [r.body.kind, r.body.email, r.body.reason, r.body.reservations.length])).toEqual([
      ['closed', `${JAKUB}@example.com`, 'Malování', 2],
      ['closed', `${VOJTECH}@example.com`, 'Malování', 1],
    ])
  })

  it('zeptá se znovu, když mezitím přibyla rezervace', async () => {
    await t.reserve(JAKUB, '10:00', '11:00', 1)
    const ids = (await close(ADMIN, 1, 1)).reservations!.map((r) => r.id)
    await t.reserve(VOJTECH, '10:00', '11:00', 1)
    const second = await close(ADMIN, 1, 1, null, ids)
    expect(second.needs_confirmation).toBe(true)
    expect(second.reservations).toHaveLength(2)
    expect(await count('public.reservations')).toBe(2)
  })

  it('bez nastavených e-mailů zavře a přizná, že nic neodešlo', async () => {
    await t.reserve(JAKUB, '10:00', '11:00', 1)
    const ids = (await close(ADMIN, 1, 1)).reservations!.map((r) => r.id)
    expect(await close(ADMIN, 1, 1, null, ids)).toMatchObject({ cancelled: 1, customers: 1, emails: 0 })
  })

  it('odmítne minulost a obrácený rozsah', async () => {
    await expect(close(ADMIN, -1, 1)).rejects.toThrow(/minulosti/)
    await expect(close(ADMIN, 2, 1)).rejects.toThrow(/Neplatný rozsah/)
  })

  it('zavřít ani otevřít den nemůže nikdo jiný než admin', async () => {
    await expect(close(JAKUB, 1, 1)).rejects.toThrow()
    await expect(close(null, 1, 1)).rejects.toThrow()
    await close(ADMIN, 1, 1)
    await t.as(JAKUB, 'delete from public.gym_closures')
    await expect(t.as(JAKUB, `insert into public.gym_closures (date) values ('2099-01-01')`)).rejects.toThrow()
    expect(await count('public.gym_closures')).toBe(1)
  })

  describe('na část dne', () => {
    const closeTime = async (from: number, to: number, start: string | null, end: string | null, confirmed: string[] = []) => {
      const [row] = await t.as<{ r: CloseResult }>(
        ADMIN,
        `select public.admin_close_days(${day(from)}, ${day(to)}, 'Úklid', $1, $2, $3) as r`,
        [confirmed, start, end],
      )
      return row.r
    }

    it('odmítne jen rezervace, které do zavřeného času zasahují', async () => {
      await closeTime(1, 1, '12:00', '14:00')
      await expect(t.reserve(JAKUB, '11:30', '12:15', 1)).rejects.toThrow('zavřená od 12:00 do 14:00')
      await expect(t.reserve(JAKUB, '12:30', '13:00', 1)).rejects.toThrow(/zavřená/)
      expect(await t.reserve(JAKUB, '11:00', '12:00', 1)).toBeNull()
      expect(await t.reserve(JAKUB, '14:00', '15:00', 1)).toBeNull()
    })

    it('zruší po potvrzení jen dotčené rezervace', async () => {
      await setUpEmails()
      await t.reserve(JAKUB, '11:00', '12:00', 1)
      await t.reserve(VOJTECH, '11:30', '12:30', 1)
      const first = await closeTime(1, 1, '12:00', '14:00')
      expect(first.reservations).toHaveLength(1)
      expect(await count('public.gym_closures')).toBe(0)

      const result = await closeTime(1, 1, '12:00', '14:00', first.reservations!.map((r) => r.id))
      expect(result).toEqual({ needs_confirmation: false, cancelled: 1, customers: 1, emails: 1 })
      const { rows } = await t.db.query('select user_id from public.reservations')
      expect(rows).toEqual([{ user_id: JAKUB }])
    })

    it('den může mít víc úseků, zavření celého dne je nahradí', async () => {
      await closeTime(1, 1, '08:00', '09:00')
      await closeTime(1, 1, '12:00', '14:00')
      expect(await count('public.gym_closures')).toBe(2)
      await close(ADMIN, 1, 1)
      expect(await count('public.gym_closures')).toBe(1)
      await expect(closeTime(1, 1, '08:00', '09:00')).rejects.toThrow(/zavřený celý/)
    })

    it('odmítne neplatný čas', async () => {
      await expect(closeTime(1, 1, '14:00', '12:00')).rejects.toThrow(/Neplatný čas/)
      await expect(closeTime(1, 1, '14:00', null)).rejects.toThrow(/Neplatný čas/)
    })
  })
})
