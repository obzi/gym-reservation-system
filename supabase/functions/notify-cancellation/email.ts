export interface CancellationPayload {
  email: string
  display_name: string
  date: string
  start_time: string
  end_time: string
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function renderCancellationEmail({ display_name, date, start_time, end_time }: CancellationPayload): string {
  const formattedDate = date.split('-').reverse().join('.')
  return `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;">
          <h2 style="color:#1e293b;">🏋️ Posilovna Dub</h2>
          <p>Dobrý den, ${escapeHtml(display_name)},</p>
          <p>Vaše rezervace byla zrušena správcem.</p>
          <p><strong>Datum:</strong> ${escapeHtml(formattedDate)}</p>
          <p><strong>Čas:</strong> ${escapeHtml(start_time.slice(0, 5))} – ${escapeHtml(end_time.slice(0, 5))}</p>
          <p style="color:#64748b;font-size:13px;">Pokud máte dotazy, kontaktujte správce posilovny.</p>
        </div>
      `
}
