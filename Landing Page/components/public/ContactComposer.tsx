'use client';

import React, { useState } from 'react';
import { Send, MessageCircle } from 'lucide-react';

export function ContactComposer({
  whatsappNumber,
  supportEmail,
}: {
  whatsappNumber: string;
  supportEmail: string;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('Bantuan Pencarian Kost');
  const [message, setMessage] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const waClean = whatsappNumber.replace(/^0/, '62').replace(/\D/g, '');

  const handleOpenWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    const composed = `Halo Tim CariKostKita,\nNama: ${name || '-'}\nTopik: ${topic}\nPesan: ${message}`;
    window.open(
      `https://wa.me/${waClean}?text=${encodeURIComponent(composed)}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleSendDirectEmail = async () => {
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFeedback({
        kind: 'error',
        text: 'Masukkan alamat email aktif Anda agar tim kami bisa membalas pesan Anda.',
      });
      return;
    }
    if (name.trim().length < 2 || message.trim().length < 5) {
      setFeedback({
        kind: 'error',
        text: 'Lengkapi nama (min 2 huruf) dan isi pesan (min 5 huruf) sebelum mengirim.',
      });
      return;
    }

    setSendingEmail(true);
    try {
      const res = await fetch('/api/bff/api/v1/public/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: trimmedEmail,
          topic,
          message: message.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          kind: 'error',
          text: json?.detail || 'Gagal mengirim pesan email. Anda dapat mencoba via WhatsApp.',
        });
        return;
      }
      setFeedback({
        kind: 'success',
        text: json?.message || 'Pesan berhasil dikirim ke tim dukungan CariKostKita.',
      });
      setMessage('');
    } catch {
      const subject = `[CariKostKita] ${topic} - ${name || 'Pengguna'}`;
      const body = `Nama: ${name || '-'}\nEmail: ${trimmedEmail}\nTopik: ${topic}\n\n${message}`;
      window.location.href = `mailto:${supportEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <form onSubmit={handleOpenWhatsApp} className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
      <h2 className="text-lg font-extrabold text-[#261B19]">Kirim Pesan Langsung ke Tim Dukungan</h2>
      <p className="text-xs text-[#5C4E4B]">
        Pesan Anda diteruskan ke saluran WhatsApp resmi atau langsung ke kotak masuk webmail tim CariKostKita.
      </p>

      {feedback && (
        <div
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border p-3 text-xs font-semibold ${
            feedback.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="contact-name" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Nama Anda
          </label>
          <input
            id="contact-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama lengkap"
            className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm focus:border-[#790F13] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="contact-email" className="block text-xs font-bold text-[#5C4E4B] mb-1">
            Email Anda (untuk balasan)
          </label>
          <input
            id="contact-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm focus:border-[#790F13] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-topic" className="block text-xs font-bold text-[#5C4E4B] mb-1">
          Topik
        </label>
        <select
          id="contact-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm focus:border-[#790F13] focus:outline-none"
        >
          <option value="Bantuan Pencarian Kost">Bantuan Pencarian Kost</option>
          <option value="Pendaftaran & Verifikasi Pemilik">Pendaftaran &amp; Verifikasi Pemilik</option>
          <option value="Laporan Data Kost">Laporan Data Kost</option>
          <option value="Kerja Sama & Masukan">Kerja Sama &amp; Masukan</option>
        </select>
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-xs font-bold text-[#5C4E4B] mb-1">
          Isi Pesan
        </label>
        <textarea
          id="contact-message"
          rows={4}
          required
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tuliskan pertanyaan atau kendala Anda..."
          className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm focus:border-[#790F13] focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-extrabold text-white hover:bg-[#5F0C0F]"
        >
          <MessageCircle className="h-4 w-4" />
          Kirim via WhatsApp Resmi
        </button>
        <button
          type="button"
          disabled={sendingEmail}
          onClick={handleSendDirectEmail}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8CEBF] bg-white px-5 py-2.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          {sendingEmail ? 'Mengirim...' : 'Kirim Langsung via Email'}
        </button>
      </div>
    </form>
  );
}
