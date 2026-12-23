interface CancelledSlot {
  date: string
  start_time: string
  end_time: string
}

export type CancellationPayload = { email: string; display_name: string } & (
  // Admin zrušil jednu rezervaci.
  | ({ kind?: undefined } & CancelledSlot)
  // Posilovna je zavřená, jeden e-mail shrnuje všechny zrušené termíny.
  | { kind: 'closed'; reason: string | null; reservations: CancelledSlot[] }
)

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const formatSlot = ({ date, start_time, end_time }: CancelledSlot) =>
  escapeHtml(`${date.split('-').reverse().join('.')} ${start_time.slice(0, 5)} – ${end_time.slice(0, 5)}`)

export function renderCancellationEmail(payload: CancellationPayload): { subject: string; html: string } {
  const closed = payload.kind === 'closed'
  const slots = closed ? payload.reservations : [payload]
  const many = slots.length > 1

  const subject = closed
    ? `Posilovna je zavřená – ${many ? 'vaše rezervace byly zrušeny' : 'vaše rezervace byla zrušena'}`
    : 'Vaše rezervace byla zrušena'
  const message = closed
    ? `${many ? 'vaše rezervace byly zrušeny' : 'vaše rezervace byla zrušena'}, protože posilovna je v tomto termínu zavřená.`
    : 'vaše rezervace byla zrušena správcem.'

  return {
    subject,
    html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;">
          <h2 style="color:#1b211c;">🏋️ Posilovna Dub</h2>
          <p>Dobrý den, ${escapeHtml(payload.display_name)},</p>
          <p>${message}</p>
          <ul>${slots.map((slot) => `<li><strong>${formatSlot(slot)}</strong></li>`).join('')}</ul>
          ${closed && payload.reason ? `<p><strong>Důvod:</strong> ${escapeHtml(payload.reason)}</p>` : ''}
          <p style="color:#5f6a61;font-size:13px;">Pokud máte dotazy, kontaktujte správce posilovny.</p>
        </div>
      `,
  }
}
