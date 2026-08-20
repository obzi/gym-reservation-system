import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import nodemailer from "npm:nodemailer@6"

const GMAIL_USER = Deno.env.get('GMAIL_USER')
const GMAIL_APP_PASSWORD = Deno.env.get('GMAIL_APP_PASSWORD')

interface CancellationPayload {
  email: string
  display_name: string
  date: string
  start_time: string
  end_time: string
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  try {
    const payload: CancellationPayload = await req.json()
    const { email, display_name, date, start_time, end_time } = payload

    const formattedDate = date.split('-').reverse().join('.')

    if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
      console.error('Gmail credentials not configured')
      return new Response(JSON.stringify({ error: 'Email service not configured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
    })

    await transporter.sendMail({
      from: `"Posilovna Dub" <${GMAIL_USER}>`,
      to: email,
      subject: 'Vaše rezervace byla zrušena',
      html: `
        <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;">
          <h2 style="color:#1e293b;">🏋️ Posilovna Dub</h2>
          <p>Dobrý den, ${display_name},</p>
          <p>Vaše rezervace byla zrušena správcem.</p>
          <p><strong>Datum:</strong> ${formattedDate}</p>
          <p><strong>Čas:</strong> ${start_time} – ${end_time}</p>
          <p style="color:#64748b;font-size:13px;">Pokud máte dotazy, kontaktujte správce posilovny.</p>
        </div>
      `,
    })

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (error) {
    console.error('Email error:', error)
    return new Response(JSON.stringify({ error: String(error) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }
})
