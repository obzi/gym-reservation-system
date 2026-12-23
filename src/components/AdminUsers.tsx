import { useCallback, useEffect, useState } from 'react'
import { Trash2, UserCheck, UserX } from 'lucide-react'
import { translateError } from '../lib/errors'
import { matchesSearch } from '../lib/search'
import { supabase } from '../lib/supabase'
import { useToast } from '../lib/toast'
import type { UserWithEmail } from '../types'
import { ConfirmSheet } from './ConfirmSheet'

export function AdminUsers({ userId }: { userId: string }) {
  const toast = useToast()
  const [users, setUsers] = useState<UserWithEmail[] | null>(null)
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState<UserWithEmail | null>(null)

  const fetchUsers = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_users')
    if (error) toast(translateError(error.message), 'error')
    setUsers((previous) => (data as UserWithEmail[] | null) ?? previous ?? [])
  }, [toast])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- stav se mění až po odpovědi serveru
  useEffect(() => { fetchUsers() }, [fetchUsers])

  const toggleActive = async (user: UserWithEmail) => {
    const { error } = await supabase.from('profiles').update({ active: !user.active }).eq('id', user.id)
    if (error) toast(translateError(error.message), 'error')
    else toast(user.active ? `${user.display_name} teď nemůže rezervovat` : `${user.display_name} může znovu rezervovat`)
    fetchUsers()
  }

  const deleteUser = async (user: UserWithEmail) => {
    const { error } = await supabase.rpc('admin_delete_user', { p_user_id: user.id })
    setDeleting(null)
    if (error) toast(translateError(error.message), 'error')
    else toast('Uživatel smazán')
    fetchUsers()
  }

  if (!users) return <p className="text-theme-secondary">Načítám…</p>

  const found = users.filter((u) => matchesSearch(search, u.display_name, u.email))
  const iconButton = 'size-11 shrink-0 grid place-items-center rounded-full hover:bg-theme-hover'

  return (
    <section>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Hledat jméno nebo e-mail"
        aria-label="Hledat uživatele"
        className="field w-full mb-2"
      />
      <p className="text-sm text-theme-secondary mb-3">
        {search.trim() ? `Nalezeno ${found.length} z ${users.length}` : `Celkem ${users.length}`}
      </p>
      {found.length === 0 ? (
        <p className="rounded-2xl border border-theme-border bg-theme-surface p-4 text-sm text-theme-secondary">Nikdo neodpovídá hledání</p>
      ) : (
        <ul className="rounded-2xl border border-theme-border bg-theme-surface divide-y divide-theme-border">
          {found.map((user) => (
            <li key={user.id} className="flex items-center gap-1 pl-4 pr-2 py-2">
              <div className="flex-1 min-w-0 text-sm">
                <div className="flex items-center gap-2">
                  <span className={`truncate font-medium ${user.active ? '' : 'text-theme-secondary'}`}>{user.display_name}</span>
                  {user.role === 'admin' && <span className="rounded-md bg-accent-soft px-1.5 text-[13px] text-accent">admin</span>}
                  {!user.active && <span className="rounded-md bg-block px-1.5 text-[13px]">pozastavený</span>}
                </div>
                <div className="truncate text-theme-secondary">{user.email}</div>
              </div>
              {user.id !== userId && (
                <>
                  <button
                    onClick={() => toggleActive(user)}
                    aria-label={`${user.active ? 'Pozastavit' : 'Povolit'} uživatele ${user.display_name}`}
                    title={user.active ? 'Pozastavit' : 'Povolit'}
                    className={`${iconButton} ${user.active ? 'text-theme-secondary' : 'text-accent'}`}
                  >
                    {user.active ? <UserX size={18} /> : <UserCheck size={18} />}
                  </button>
                  <button
                    onClick={() => setDeleting(user)}
                    aria-label={`Smazat uživatele ${user.display_name}`}
                    title="Smazat"
                    className={`${iconButton} text-danger`}
                  >
                    <Trash2 size={18} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmSheet title={`Smazat uživatele ${deleting.display_name}?`} confirmLabel="Smazat uživatele" onConfirm={() => deleteUser(deleting)} onClose={() => setDeleting(null)}>
          <p>Smaže se jeho účet i všechny rezervace. Nejde to vrátit. Pokud ho chceš jen zastavit, použij pozastavení.</p>
        </ConfirmSheet>
      )}
    </section>
  )
}
