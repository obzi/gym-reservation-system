import { CalendarDays, CircleUser, ListChecks, Settings } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'

/** Navigace: na mobilu lišta dole, na počítači sloupec vlevo. */
export function AppShell({ isAdmin }: { isAdmin: boolean }) {
  const items = [
    { to: '/', label: 'Kalendář', icon: CalendarDays },
    { to: '/moje', label: 'Moje', icon: ListChecks },
    { to: '/profil', label: 'Profil', icon: CircleUser },
    ...(isAdmin ? [{ to: '/admin', label: 'Správa', icon: Settings }] : []),
  ]

  return (
    <div className="min-h-dvh bg-theme-bg text-theme-text pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-24">
      <nav
        aria-label="Hlavní"
        className="fixed z-40 inset-x-0 bottom-0 flex justify-around bg-theme-surface border-t border-theme-border px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:inset-y-0 md:right-auto md:w-24 md:flex-col md:justify-start md:gap-2 md:border-t-0 md:border-r md:pt-6"
      >
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) =>
              `flex flex-1 md:flex-none flex-col items-center gap-0.5 rounded-xl py-2 text-[13px] ${isActive ? 'text-accent font-semibold bg-accent-soft' : 'text-theme-secondary hover:bg-theme-hover'}`}
          >
            <Icon size={20} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
