'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json?.detail || 'Gagal mengirim permintaan pemulihan.');
        return;
      }
      setMessage(
        json?.message ||
          'Jika email terdaftar, instruksi pemulihan telah dikirim. Jika membutuhkan reset cepat, hubungi tim dukungan admin.'
      );
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FCFAF5] text-[#261B19] flex flex-col justify-center py-12 px-4 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <Link href="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4E4B] hover:text-[#790F13]">
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Login
        </Link>

        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-7 shadow-sm space-y-5">
          <div>
            <h1 className="text-xl font-extrabold">Lupa Kata Sandi</h1>
            <p className="mt-1 text-xs text-[#5C4E4B]">
              Masukkan alamat email akun CariKostKita Anda.
            </p>
          </div>

          {message && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-900 space-y-2">
              <p>{message}</p>
              <Link href="/kontak" className="inline-block underline font-bold text-[#790F13]">
                Butuh bantuan admin? Hubungi kami
              </Link>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Email Akun</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
            >
              <Mail className="h-4 w-4" />
              {loading ? 'Mengirim...' : 'Kirim Permintaan Pemulihan'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
