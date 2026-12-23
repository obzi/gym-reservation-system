import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/ToastProvider'
import { useAuth } from './hooks/useAuth'
import { useSettings } from './hooks/useSettings'
import { BASE_PATH } from './lib/app-url'
import { AdminPage } from './pages/AdminPage'
import { CalendarPage } from './pages/CalendarPage'
import { InstallPage } from './pages/InstallPage'
import { LoginPage } from './pages/LoginPage'
import { MyReservationsPage } from './pages/MyReservationsPage'
import { ProfilePage } from './pages/ProfilePage'
import { RegisterPage } from './pages/RegisterPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'

export default function App() {
  const { user, profile, loading, signIn, signUp, signOut, resetPassword, updatePassword, updateDisplayName, isAdmin, isRecovery } = useAuth()
  const { settings, loading: settingsLoading, updateSettings } = useSettings(user?.id)

  if (loading || settingsLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-theme-bg">
        <div className="text-theme-secondary">Načítám...</div>
      </div>
    )
  }

  if (isRecovery && user) {
    return <ResetPasswordPage onUpdatePassword={updatePassword} />
  }

  return (
    <BrowserRouter basename={BASE_PATH || '/'}>
      <ToastProvider>
        {user && profile ? (
          <Routes>
            <Route element={<AppShell isAdmin={isAdmin} />}>
              <Route index element={<CalendarPage userId={user.id} settings={settings} />} />
              <Route path="moje" element={<MyReservationsPage userId={user.id} settings={settings} />} />
              <Route path="profil" element={<ProfilePage profile={profile} email={user.email ?? ''} onUpdateName={updateDisplayName} onSignOut={signOut} />} />
              {isAdmin && (
                <Route path="admin" element={<AdminPage userId={user.id} settings={settings} onUpdateSettings={updateSettings} />} />
              )}
            </Route>
            <Route path="instalace" element={<InstallPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        ) : (
          <Routes>
            <Route index element={<LoginPage onSignIn={signIn} onResetPassword={resetPassword} />} />
            <Route path="register" element={<RegisterPage onSignUp={signUp} />} />
            <Route path="instalace" element={<InstallPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </ToastProvider>
    </BrowserRouter>
  )
}
