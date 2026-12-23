import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isInstalled, isIos, useInstallPrompt } from '../lib/install'

function Steps({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-theme-border bg-theme-surface p-4">
      <h2 className="font-semibold mb-2">{title}</h2>
      <ol className="list-decimal pl-5 space-y-1.5 text-sm">{children}</ol>
      {note && <p className="text-sm text-theme-secondary mt-3">{note}</p>}
    </section>
  )
}

/** Návod, jak si aplikaci přidat na plochu. Funguje i bez přihlášení, jde tedy poslat komukoli. */
export function InstallPage() {
  const install = useInstallPrompt()

  const iphone = (
    <Steps key="iphone" title="iPhone a iPad" note="Aplikace se na ploše otevírá zvlášť, poprvé se v ní proto přihlas znovu.">
      <li>Otevři tuto stránku v <strong>Safari</strong>.</li>
      <li>Klepni na <strong>Sdílet</strong> (čtverec se šipkou nahoru). Když ho nevidíš, je pod třemi tečkami.</li>
      <li>Sjeď níž a vyber <strong>Přidat na plochu</strong>.</li>
      <li>Potvrď tlačítkem <strong>Přidat</strong>.</li>
    </Steps>
  )
  const android = (
    <Steps key="android" title="Android">
      <li>Otevři tuto stránku v prohlížeči <strong>Chrome</strong>.</li>
      <li>Vpravo nahoře klepni na <strong>tři tečky</strong>.</li>
      <li>Vyber <strong>Přidat na plochu</strong> nebo <strong>Nainstalovat aplikaci</strong>.</li>
      <li>Potvrď tlačítkem <strong>Nainstalovat</strong>.</li>
    </Steps>
  )

  return (
    <main className="min-h-dvh bg-theme-bg text-theme-text">
      <div className="max-w-xl mx-auto p-4 space-y-4">
        <h1 className="text-xl font-bold">Aplikace do telefonu</h1>
        {isInstalled() ? (
          <p className="text-sm">Hotovo, aplikaci už máš na ploše.</p>
        ) : (
          <>
            <p className="text-sm text-theme-secondary">Rezervace si přidáš na plochu jako běžnou aplikaci. Nic se nestahuje z obchodu a aktualizuje se sama.</p>
            {install && <button onClick={install} className="btn btn-primary w-full"><Download size={18} /> Přidat na plochu</button>}
            {isIos() ? [iphone, android] : [android, iphone]}
            <p className="text-sm text-theme-secondary">
              Otevřel ses sem z Messengeru, WhatsAppu nebo Instagramu? Jejich vestavěný prohlížeč přidání na plochu neumí. Otevři odkaz v Safari nebo v Chromu.
            </p>
          </>
        )}
        <Link to="/" className="btn btn-quiet w-full">Zpět na rezervace</Link>
      </div>
    </main>
  )
}
