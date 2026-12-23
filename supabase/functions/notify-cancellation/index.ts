import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import nodemailer from "npm:nodemailer@6"
import { renderCancellationEmail, type CancellationPayload } from "./email.ts"

const GMAIL_USER = Deno.env.get('GMAIL_USER')
const GMAIL_APP_PASSWORD = Deno.env.get('GMAIL_APP_PASSWORD')
const NOTIFY_SECRET = Deno.env.get('NOTIFY_SECRET')

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  // Volat smí jen databáze. Ověření JWT je vypnuté (config.toml), pustilo by i veřejný klíč.
  if (!NOTIFY_SECRET || req.headers.get('Authorization') !== `Bearer ${NOTIFY_SECRET}`) {
    return new Response('Forbidden', { status: 403 })
  }

  try {
    const payload: CancellationPayload = await req.json()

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

    const { subject, html } = renderCancellationEmail(payload)
    await transporter.sendMail({
      from: `"Posilovna Dub" <${GMAIL_USER}>`,
      to: payload.email,
      subject,
      html,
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
