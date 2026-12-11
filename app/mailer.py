"""Transactional email dispatcher powered by Resend HTTP API."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import html
import logging
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger("carikostkita_api.mailer")
RESEND_EMAILS_URL = "https://api.resend.com/emails"


def _render_email_frame(*, preheader: str, title: str, body_html: str, footer_note: str) -> str:
    safe_preheader = html.escape(preheader)
    safe_title = html.escape(title)
    safe_footer = html.escape(footer_note)
    return f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#FCFAF5;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#261B19;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">{safe_preheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FCFAF5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E8E0D5;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#790F13;padding:24px 28px;">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#E8C589;">CariKostKita · Pekanbaru</p>
              <h1 style="margin:6px 0 0 0;font-size:20px;line-height:1.3;font-weight:800;color:#FFFFFF;">{safe_title}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.65;color:#261B19;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #E8E0D5;background-color:#F6F2EA;padding:18px 28px;font-size:12px;line-height:1.5;color:#6A5D5A;">
              <p style="margin:0 0 6px 0;">{safe_footer}</p>
              <p style="margin:0;">Butuh bantuan? Balas email ini atau hubungi <a href="mailto:support@carikostkita.my.id" style="color:#790F13;font-weight:700;text-decoration:none;">support@carikostkita.my.id</a> · <a href="https://carikostkita.my.id" style="color:#790F13;font-weight:700;text-decoration:none;">carikostkita.my.id</a></p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


async def send_email(
    *,
    to: str | list[str],
    subject: str,
    html_body: str,
    text_body: str | None = None,
    reply_to: str | None = None,
) -> dict[str, Any] | None:
    """Send an email via Resend REST API; returns None cleanly when unconfigured."""
    settings = get_settings()
    api_key = (settings.resend_api_key or "").strip()
    if not api_key:
        logger.info("RESEND_API_KEY is not configured; skipping email to %s", to)
        return None

    recipients = [to] if isinstance(to, str) else list(to)
    payload: dict[str, Any] = {
        "from": settings.email_from,
        "to": recipients,
        "subject": subject,
        "html": html_body,
    }
    if text_body:
        payload["text"] = text_body
    effective_reply_to = (reply_to or settings.email_reply_to or "").strip()
    if effective_reply_to:
        payload["reply_to"] = effective_reply_to

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                RESEND_EMAILS_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                json=payload,
            )
            if 200 <= resp.status_code < 300:
                return resp.json()
            logger.warning("Resend API error (%s): %s", resp.status_code, resp.text[:400])
            return None
    except Exception as exc:
        logger.warning("Failed sending email via Resend: %s", exc)
        return None


async def send_password_reset_email(
    *,
    to_email: str,
    name: str,
    reset_url: str,
    expires_minutes: int = 15,
) -> dict[str, Any] | None:
    """Send password reset instructions containing a short-lived signed reset URL."""
    safe_name = html.escape(name or to_email.split("@")[0])
    safe_url = html.escape(reset_url, quote=True)
    body_html = f"""
      <p style="margin:0 0 14px 0;">Halo <strong>{safe_name}</strong>,</p>
      <p style="margin:0 0 18px 0;">Kami menerima permintaan untuk mengatur ulang kata sandi akun CariKostKita Anda. Klik tombol di bawah ini untuk membuat kata sandi baru:</p>
      <p style="margin:0 0 22px 0;">
        <a href="{safe_url}" style="display:inline-block;background-color:#790F13;color:#FFFFFF;font-weight:800;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:10px;">Atur Ulang Kata Sandi</a>
      </p>
      <p style="margin:0 0 10px 0;font-size:13px;color:#5C4E4B;">Tautan ini berlaku selama <strong>{expires_minutes} menit</strong> dan hanya dapat dipakai satu kali.</p>
      <p style="margin:0;font-size:12px;color:#6A5D5A;word-break:break-all;">Jika tombol tidak bekerja, salin tautan ini ke browser Anda:<br/><a href="{safe_url}" style="color:#790F13;">{safe_url}</a></p>
    """
    html_body = _render_email_frame(
        preheader=f"Tautan atur ulang kata sandi CariKostKita berlaku {expires_minutes} menit.",
        title="Atur Ulang Kata Sandi",
        body_html=body_html,
        footer_note="Jika Anda tidak merasa meminta reset kata sandi, abaikan email ini — kata sandi akun Anda tetap aman.",
    )
    text_body = (
        f"Halo {name or 'Pengguna'},\n\n"
        f"Buka tautan berikut untuk mengatur ulang kata sandi CariKostKita (berlaku {expires_minutes} menit):\n"
        f"{reset_url}\n\n"
        "Jika Anda tidak merasa meminta reset ini, abaikan email ini."
    )
    return await send_email(
        to=to_email,
        subject="Atur Ulang Kata Sandi Akun CariKostKita",
        html_body=html_body,
        text_body=text_body,
    )


async def send_welcome_email(*, to_email: str, name: str) -> dict[str, Any] | None:
    """Send welcome confirmation email after native registration."""
    settings = get_settings()
    site_url = settings.public_site_url.rstrip("/")
    safe_name = html.escape(name or to_email.split("@")[0])
    safe_site = html.escape(site_url, quote=True)
    body_html = f"""
      <p style="margin:0 0 14px 0;">Halo <strong>{safe_name}</strong>,</p>
      <p style="margin:0 0 16px 0;">Selamat datang di <strong>CariKostKita</strong>! Akun Anda telah aktif dan langsung tersinkron antara portal web dan aplikasi Android v1.0.</p>
      <p style="margin:0 0 22px 0;">
        <a href="{safe_site}/cari" style="display:inline-block;background-color:#790F13;color:#FFFFFF;font-weight:800;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:10px;">Jelajahi Katalog Kost</a>
      </p>
      <p style="margin:0;font-size:13px;color:#5C4E4B;">Anda dapat menyimpan kost favorit, membandingkan fasilitas, menjadwalkan survei, dan chat langsung dengan pemilik.</p>
    """
    html_body = _render_email_frame(
        preheader="Akun CariKostKita Anda telah aktif.",
        title="Selamat Datang di CariKostKita",
        body_html=body_html,
        footer_note="Email ini dikirim otomatis saat pendaftaran akun berhasil.",
    )
    text_body = (
        f"Halo {name or 'Pengguna'},\n\n"
        f"Selamat datang di CariKostKita! Akun Anda sudah aktif di {site_url}/cari."
    )
    return await send_email(
        to=to_email,
        subject="Selamat Datang di CariKostKita",
        html_body=html_body,
        text_body=text_body,
    )


async def send_contact_support_email(
    *,
    sender_name: str,
    sender_email: str,
    topic: str,
    message: str,
) -> dict[str, Any] | None:
    """Forward a public support message from /kontak directly to the admin mailbox."""
    settings = get_settings()
    admin_inbox = (settings.email_reply_to or "support@carikostkita.my.id").strip()
    safe_name = html.escape(sender_name)
    safe_email = html.escape(sender_email)
    safe_topic = html.escape(topic)
    safe_msg = html.escape(message).replace("\n", "<br/>")
    body_html = f"""
      <p style="margin:0 0 12px 0;">Pesan baru dari formulir kontak portal CariKostKita:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="6" style="background-color:#FCFAF5;border:1px solid #E8E0D5;border-radius:10px;font-size:13px;">
        <tr><td style="width:110px;font-weight:700;color:#6A5D5A;">Nama</td><td>{safe_name}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Email</td><td>{safe_email}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Topik</td><td>{safe_topic}</td></tr>
      </table>
      <div style="margin-top:16px;padding:14px;border-left:3px solid #790F13;background-color:#FDF2F2;font-size:13px;line-height:1.6;">
        {safe_msg}
      </div>
    """
    html_body = _render_email_frame(
        preheader=f"Pesan dukungan baru: {topic}",
        title=f"Pesan Kontak: {topic}",
        body_html=body_html,
        footer_note="Balas langsung email ini untuk menjawab pengirim melalui webmail Zoho Anda.",
    )
    text_body = f"Nama: {sender_name}\nEmail: {sender_email}\nTopik: {topic}\n\n{message}"
    return await send_email(
        to=admin_inbox,
        subject=f"[Kontak Web] {topic} — {sender_name}",
        html_body=html_body,
        text_body=text_body,
        reply_to=sender_email,
    )


def _format_wib_timestamp() -> str:
    wib = timezone(timedelta(hours=7))
    now = datetime.now(wib)
    months = (
        "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
        "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    )
    return f"{now.day:02d} {months[now.month - 1]} {now.year}, {now.hour:02d}:{now.minute:02d} WIB"


async def send_login_notification_email(
    *,
    to_email: str,
    name: str,
    method: str = "Email & Kata Sandi",
    ip_address: str = "-",
    user_agent: str = "-",
    logged_in_at: str | None = None,
) -> dict[str, Any] | None:
    """Send account confirmation and login activity email after successful authentication."""
    settings = get_settings()
    site_url = settings.public_site_url.rstrip("/")
    when_str = logged_in_at or _format_wib_timestamp()
    safe_name = html.escape(name or to_email.split("@")[0])
    safe_email = html.escape(to_email)
    safe_method = html.escape(method)
    safe_when = html.escape(when_str)
    safe_ip = html.escape(ip_address or "-")
    safe_ua = html.escape((user_agent or "-")[:140])
    safe_site = html.escape(site_url, quote=True)

    body_html = f"""
      <p style="margin:0 0 14px 0;">Halo <strong>{safe_name}</strong>,</p>
      <p style="margin:0 0 16px 0;">Akun CariKostKita Anda (<strong>{safe_email}</strong>) telah <strong>terkonfirmasi aktif</strong> dan baru saja berhasil masuk ke platform.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="7" style="background-color:#FCFAF5;border:1px solid #E8E0D5;border-radius:10px;font-size:13px;margin-bottom:20px;">
        <tr><td style="width:120px;font-weight:700;color:#6A5D5A;">Status Akun</td><td style="color:#15803D;font-weight:700;">Terkonfirmasi &amp; Aktif</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Metode Masuk</td><td>{safe_method}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Waktu Masuk</td><td>{safe_when}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Alamat IP</td><td>{safe_ip}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Perangkat</td><td style="word-break:break-word;">{safe_ua}</td></tr>
      </table>
      <p style="margin:0 0 18px 0;">
        <a href="{safe_site}/app" style="display:inline-block;background-color:#790F13;color:#FFFFFF;font-weight:800;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:10px;">Buka Dashboard CariKostKita</a>
      </p>
      <p style="margin:0;font-size:12px;color:#5C4E4B;">Jika ini bukan aktivitas Anda, segera ganti kata sandi melalui halaman <a href="{safe_site}/forgot-password" style="color:#790F13;font-weight:700;">Lupa Kata Sandi</a>.</p>
    """
    html_body = _render_email_frame(
        preheader=f"Konfirmasi masuk akun CariKostKita ({when_str}).",
        title="Konfirmasi Masuk Akun",
        body_html=body_html,
        footer_note="Notifikasi keamanan ini dikirim otomatis setiap kali akun Anda berhasil masuk.",
    )
    text_body = (
        f"Halo {name or 'Pengguna'},\n\n"
        f"Akun CariKostKita Anda ({to_email}) terkonfirmasi aktif dan baru saja berhasil masuk.\n"
        f"Metode: {method}\nWaktu: {when_str}\nIP: {ip_address}\n\n"
        f"Jika bukan Anda, segera reset kata sandi di {site_url}/forgot-password."
    )
    return await send_email(
        to=to_email,
        subject="Konfirmasi Akun & Aktivitas Masuk CariKostKita",
        html_body=html_body,
        text_body=text_body,
    )


async def send_contract_activated_email(
    *,
    to_email: str,
    recipient_name: str,
    contract_number: str,
    kost_name: str,
    start_date: str,
    end_date: str,
    document_hash: str,
) -> dict[str, Any] | None:
    """Send confirmation copy when an E-Contract is digitally signed and active."""
    settings = get_settings()
    site_url = settings.public_site_url.rstrip("/")
    safe_name = html.escape(recipient_name or "Pengguna")
    safe_number = html.escape(contract_number)
    safe_kost = html.escape(kost_name)
    safe_start = html.escape(start_date)
    safe_end = html.escape(end_date)
    safe_hash = html.escape(document_hash[:24])
    safe_site = html.escape(site_url, quote=True)

    body_html = f"""
      <p style="margin:0 0 14px 0;">Halo <strong>{safe_name}</strong>,</p>
      <p style="margin:0 0 16px 0;">Kontrak sewa digital (<strong>{safe_number}</strong>) untuk <strong>{safe_kost}</strong> telah ditandatangani dan berstatus <strong>AKTIF</strong>.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="7" style="background-color:#FCFAF5;border:1px solid #E8E0D5;border-radius:10px;font-size:13px;margin-bottom:20px;">
        <tr><td style="width:130px;font-weight:700;color:#6A5D5A;">Nomor Kontrak</td><td style="font-weight:700;">{safe_number}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Properti</td><td>{safe_kost}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Periode Sewa</td><td>{safe_start} s.d. {safe_end}</td></tr>
        <tr><td style="font-weight:700;color:#6A5D5A;">Sidik SHA-256</td><td style="font-family:monospace;font-size:12px;">{safe_hash}...</td></tr>
      </table>
      <p style="margin:0;">
        <a href="{safe_site}/app/kontrak" style="display:inline-block;background-color:#790F13;color:#FFFFFF;font-weight:800;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:10px;">Buka E-Contract</a>
      </p>
    """
    html_body = _render_email_frame(
        preheader=f"E-Contract {contract_number} untuk {kost_name} kini aktif.",
        title="Kontrak Sewa Digital Aktif",
        body_html=body_html,
        footer_note="Simpan email ini sebagai arsip persetujuan kontrak sewa digital Anda di CariKostKita.",
    )
    text_body = (
        f"Halo {recipient_name},\n\n"
        f"Kontrak {contract_number} untuk {kost_name} telah aktif ({start_date} s.d. {end_date}).\n"
        f"Hash verifikasi: {document_hash}\n\nLihat di {site_url}/app/kontrak"
    )
    return await send_email(
        to=to_email,
        subject=f"[CariKostKita] E-Contract Aktif: {contract_number}",
        html_body=html_body,
        text_body=text_body,
    )


async def send_lease_due_reminder_email(
    *,
    to_email: str,
    recipient_name: str,
    contract_number: str,
    kost_name: str,
    end_date: str,
    days_remaining: int,
    stage: str,
) -> dict[str, Any] | None:
    """Send lease expiration reminder email (H-7 / H-3)."""
    settings = get_settings()
    site_url = settings.public_site_url.rstrip("/")
    safe_name = html.escape(recipient_name or "Penghuni")
    safe_number = html.escape(contract_number)
    safe_kost = html.escape(kost_name)
    safe_end = html.escape(end_date)
    safe_stage = html.escape(stage)
    safe_site = html.escape(site_url, quote=True)

    body_html = f"""
      <p style="margin:0 0 14px 0;">Halo <strong>{safe_name}</strong>,</p>
      <p style="margin:0 0 16px 0;">Masa sewa untuk kontrak <strong>{safe_number}</strong> di <strong>{safe_kost}</strong> tersisa <strong>{int(days_remaining)} hari</strong> (berakhir pada <strong>{safe_end}</strong>).</p>
      <p style="margin:0 0 20px 0;color:#5C4E4B;">Silakan ajukan <strong>Perpanjangan Sewa</strong> atau konfirmasi <strong>Checkout</strong> melalui portal CariKostKita sebelum tanggal berakhir.</p>
      <p style="margin:0;">
        <a href="{safe_site}/app/kontrak" style="display:inline-block;background-color:#790F13;color:#FFFFFF;font-weight:800;font-size:14px;text-decoration:none;padding:12px 22px;border-radius:10px;">Kelola Perpanjangan / Checkout</a>
      </p>
    """
    html_body = _render_email_frame(
        preheader=f"Pengingat {stage}: kontrak {kost_name} berakhir {end_date}.",
        title=f"Pengingat Jatuh Tempo Sewa ({safe_stage})",
        body_html=body_html,
        footer_note="Pengingat otomatis dari modul Kontrak Sewa Digital CariKostKita.",
    )
    text_body = (
        f"Halo {recipient_name},\n\n"
        f"Pengingat {stage}: kontrak {contract_number} ({kost_name}) berakhir {end_date} "
        f"(sisa {days_remaining} hari).\nKelola perpanjangan atau checkout di {site_url}/app/kontrak."
    )
    return await send_email(
        to=to_email,
        subject=f"[CariKostKita] Pengingat {stage} Jatuh Tempo Sewa ({kost_name})",
        html_body=html_body,
        text_body=text_body,
    )
