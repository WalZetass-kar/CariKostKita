'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Search } from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';

const FAQ_DATA = [
  {
    q: 'Apakah pencarian kost dan pembuatan akun di CariKostKita gratis?',
    a: 'Ya, gratis 100% bagi pencari kost. Anda dapat mencari kost, menyimpan favorit, mengirim pesan ke pemilik, menjadwalkan survei, hingga mengajukan sewa tanpa biaya komisi perantara.',
  },
  {
    q: 'Apakah akun portal web dan Aplikasi Android terhubung?',
    a: 'Benar. Platform web di carikostkita.my.id dan aplikasi Android CariKostKita memakai server API dan basis data yang sama. Favorit, chat, booking, dan status properti langsung tersinkron.',
  },
  {
    q: 'Bagaimana cara mendaftar sebagai Pemilik Kost dan menayangkan properti?',
    a: 'Daftar atau masuk ke akun Anda, lalu buka Profil -> Daftar sebagai Pemilik Kost (atau langsung dari /register?intent=owner). Setelah verifikasi disetujui Admin, Anda dapat menambah properti dari Dashboard Pemilik (/pemilik). Setiap properti baru otomatis berstatus Menunggu Review hingga disetujui Admin.',
  },
  {
    q: 'Mengapa kost yang baru saya tambah belum muncul di halaman pencarian publik?',
    a: 'Setiap properti baru yang dibuat pemilik berstatus PENDING dan perlu ditinjau terlebih dahulu oleh tim moderator Admin di antrean verifikasi untuk menjamin keaslian foto, alamat, dan harga.',
  },
  {
    q: 'Bagaimana alur booking kamar dan verifikasi pembayaran?',
    a: 'Pencari memilih kost dan tanggal masuk lalu mengirim pengajuan booking. Setelah pemilik menyetujui, tagihan terbit otomatis. Pencari mengunggah bukti transfer pada menu Profil & Kost Saya, lalu pemilik memverifikasi agar status kamar menjadi terisi resmi.',
  },
  {
    q: 'Apakah saya bisa mengunduh aplikasi Android CariKostKita secara langsung?',
    a: 'Ya, berkas APK resmi terbaru tersedia langsung pada tombol Download APK di halaman utama CariKostKita.',
  },
];

export default function FaqPage() {
  const [query, setQuery] = useState('');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  const filtered = FAQ_DATA.filter(
    (item) =>
      item.q.toLowerCase().includes(query.toLowerCase()) ||
      item.a.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
            Pusat Bantuan
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">Pertanyaan yang Sering Diajukan</h1>
          <p className="text-sm text-[#5C4E4B]">
            Temukan jawaban mengenai pencarian kost, akun terpadu Web &amp; Android, hingga pengelolaan properti pemilik.
          </p>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari topik pertanyaan (mis. verifikasi, booking, APK)..."
            className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-white pl-10 pr-4 text-sm focus:border-[#790F13] focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
          />
        </div>

        <div className="space-y-3">
          {filtered.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-[#E8E0D5] bg-white overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-extrabold text-sm text-[#261B19] hover:bg-[#FCFAF5]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#790F13] transition ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-[#E8E0D5] bg-[#FCFAF5]/50 px-5 py-4 text-sm text-[#5C4E4B] leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-[#F0CECE] bg-[#FDF2F2] p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="text-sm font-extrabold text-[#790F13]">Masih membutuhkan bantuan?</p>
            <p className="text-xs text-[#5C4E4B]">Tim kami siap membantu melalui WhatsApp dan email resmi.</p>
          </div>
          <Link
            href="/kontak"
            className="rounded-xl bg-[#790F13] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
          >
            Hubungi Kami
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
