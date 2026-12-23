import { expect, it } from 'vitest'
import { renderCancellationEmail } from '../functions/notify-cancellation/email'

it('e-mail obsahuje termín a neinterpretuje HTML ve jméně', () => {
  const html = renderCancellationEmail({
    email: 'a@example.com',
    display_name: '<a href="https://zly.example">klikni</a>',
    date: '2026-12-24',
    start_time: '12:00:00',
    end_time: '13:00:00',
  })
  expect(html).toContain('24.12.2026')
  expect(html).toContain('12:00 – 13:00')
  expect(html).not.toContain('<a ')
})
