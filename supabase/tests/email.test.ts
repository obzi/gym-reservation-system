import { expect, it } from 'vitest'
import { renderCancellationEmail } from '../functions/notify-cancellation/email'

const slot = { date: '2026-12-24', start_time: '12:00:00', end_time: '13:00:00' }

it('zrušení adminem: obsahuje termín a neinterpretuje HTML ve jméně', () => {
  const { subject, html } = renderCancellationEmail({
    email: 'a@example.com',
    display_name: '<a href="https://zly.example">klikni</a>',
    ...slot,
  })
  expect(subject).toBe('Vaše rezervace byla zrušena')
  expect(html).toContain('24.12.2026 12:00 – 13:00')
  expect(html).not.toContain('<a ')
})

it('zavřená posilovna: uvede důvod a všechny termíny', () => {
  const { subject, html } = renderCancellationEmail({
    kind: 'closed',
    email: 'a@example.com',
    display_name: 'Jakub',
    reason: 'Malování <b>',
    reservations: [slot, { ...slot, date: '2026-12-25' }],
  })
  expect(subject).toMatch(/^Posilovna je zavřená/)
  expect(html).toContain('protože posilovna je v tomto termínu zavřená')
  expect(html).toContain('24.12.2026')
  expect(html).toContain('25.12.2026')
  expect(html).toContain('Malování &#60;b&#62;')
})
