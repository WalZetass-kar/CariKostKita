'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'react-qr-code';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  User,
  Upload,
  ShieldCheck,
  CalendarCheck,
  Receipt,
  Wrench,
  FileText,
  Building2,
  Mail,
  Phone,
  Lock,
  ArrowRight,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch, uploadImageViaBff, ApiClientError } from '@/lib/bff-client';
import { formatDateId, formatRupiah, isOwnerRole, normalizeMediaUrl } from '@/lib/slug';
import type { BookingItem, InvoiceItem, SurveyItem } from '@/lib/types';
import { LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { ConfirmModal, Modal } from '@/components/ui/Modal';
import { InvoiceLineItemsModal } from '@/components/kost/InvoiceLineItemsDrawer';

interface MyKostPayload {
  has_active_kost: boolean;
  kost?: { id: number; name?: string; address?: string };
  room?: { id: number; name?: string; room_type?: string; price?: number };
  invoices?: InvoiceItem[];
  tickets?: { id: number; title: string; category: string; status: string; created_at?: string }[];
}

const INPUT_CLASS =
  'h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition';

function AppProfilInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isOwnerPortal = Boolean(pathname?.startsWith('/pemilik'));
  const tabParam = searchParams.get('tab');
  const upgradeParam = searchParams.get('upgrade');
  const resolvedTab: 'profile' | 'stay' | 'owner' =
    upgradeParam === 'owner' || tabParam === 'owner'
      ? 'owner'
      : tabParam === 'stay'
        ? 'stay'
        : 'profile';
  const { user, refreshUser, setUser } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'profile' | 'stay' | 'owner'>(resolvedTab);

  useEffect(() => {
    setTab(resolvedTab);
  }, [resolvedTab]);
  const [nama, setNama] = useState(user?.nama || '');
  const [noHp, setNoHp] = useState(user?.no_hp || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || '');
  const [avatarImgErr, setAvatarImgErr] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [myKost, setMyKost] = useState<MyKostPayload | null>(null);

  const [proofModalInvoice, setProofModalInvoice] = useState<InvoiceItem | null>(null);
  const [detailInvoice, setDetailInvoice] = useState<InvoiceItem | null>(null);
  const [proofUrl, setProofUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofNote, setProofNote] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  const [contractData, setContractData] = useState<Record<string, unknown> | null>(null);

  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCat, setTicketCat] = useState('Fasilitas');
  const [ticketDesc, setTicketDesc] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const [ownerVerifStatus, setOwnerVerifStatus] = useState<string>('NONE');
  const [ownerRevisionNote, setOwnerRevisionNote] = useState<string | null>(null);
  const [docUrl, setDocUrl] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [ownerNote, setOwnerNote] = useState('');
  const [submittingOwner, setSubmittingOwner] = useState(false);

  useEffect(() => {
    if (user) {
      setNama((prev) => prev || user.nama || '');
      setNoHp((prev) => prev || user.no_hp || '');
      setBio((prev) => prev || user.bio || '');
      setAvatarUrl((prev) => prev || user.avatar_url || '');
    }
  }, [user]);

  const loadAccountActivity = useCallback(async () => {
    const [bRes, iRes, sRes, mkRes, ovRes] = await Promise.all([
      fetch('/api/bff/api/v1/bookings?scope=seeker', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      fetch('/api/bff/api/v1/invoices?scope=seeker', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      fetch('/api/bff/api/v1/surveys?scope=seeker', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      fetch('/api/bff/api/v1/my-kost', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
      fetch('/api/bff/api/v1/me/owner-verification', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
    ]);

    if (bRes?.ok) {
      const bj = await bRes.json();
      setBookings(Array.isArray(bj?.data) ? bj.data : []);
    }
    if (iRes?.ok) {
      const ij = await iRes.json();
      setInvoices(Array.isArray(ij?.data) ? ij.data : []);
    }
    if (sRes?.ok) {
      const sj = await sRes.json();
      setSurveys(Array.isArray(sj?.data) ? sj.data : []);
    }
    if (mkRes?.ok) {
      const mj = await mkRes.json();
      setMyKost(mj?.data || null);
    }
    if (ovRes?.ok) {
      const oj = await ovRes.json();
      setOwnerVerifStatus(oj?.data?.verification_status || 'NONE');
      setOwnerRevisionNote(oj?.data?.catatan_revisi || null);
    }
  }, []);

  useEffect(() => {
    void loadAccountActivity();
  }, [loadAccountActivity]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadImageViaBff(file);
      setAvatarImgErr(false);
      setAvatarUrl(uploaded.url);
      await bffFetch('/api/bff/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ avatar_url: uploaded.url }),
      });
      await refreshUser();
      toast({ title: 'Foto profil diperbarui', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah foto', kind: 'error' });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSaveProfile();
  };

  const executeSaveProfile = async () => {
    setSavingProfile(true);
    try {
      const res = await bffFetch<{ data: typeof user }>('/api/bff/api/v1/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          nama: nama.trim(),
          no_hp: noHp.trim() || null,
          bio: bio.trim() || null,
          avatar_url: avatarUrl || null,
        }),
      });
      if (res?.data) setUser(res.data);
      toast({ title: 'Profil tersimpan', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan profil', kind: 'error' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadProofFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const uploaded = await uploadImageViaBff(file);
      setProofUrl(uploaded.url);
      toast({ title: 'Bukti transfer diunggah', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah bukti', kind: 'error' });
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofModalInvoice || !proofUrl.trim()) return;
    setSubmittingProof(true);
    try {
      await bffFetch(`/api/bff/api/v1/invoices/${proofModalInvoice.id}/submit-proof`, {
        method: 'POST',
        body: JSON.stringify({
          payment_proof_url: proofUrl.trim(),
          payment_method: 'TRANSFER_MANUAL',
          payment_note: proofNote.trim() || null,
        }),
      });
      setProofModalInvoice(null);
      setProofUrl('');
      setProofNote('');
      await loadAccountActivity();
      toast({ title: 'Bukti pembayaran dikirim ke pemilik', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengirim bukti', kind: 'error' });
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleCancelBooking = async (bookingId: number) => {
    try {
      await bffFetch(`/api/bff/api/v1/bookings/${bookingId}/cancel`, { method: 'PATCH' });
      await loadAccountActivity();
      toast({ title: 'Booking dibatalkan', kind: 'info' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal membatalkan booking', kind: 'error' });
    }
  };

  const handleOpenContract = async (bookingId: number) => {
    try {
      const res = await bffFetch<{ data: Record<string, unknown> }>(
        `/api/bff/api/v1/bookings/${bookingId}/contract`
      );
      setContractData(res?.data || null);
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Kontrak belum tersedia', kind: 'error' });
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTicket(true);
    try {
      await bffFetch('/api/bff/api/v1/my-kost/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: ticketCat,
          title: ticketTitle.trim(),
          description: ticketDesc.trim(),
        }),
      });
      setTicketTitle('');
      setTicketDesc('');
      await loadAccountActivity();
      toast({ title: 'Keluhan dikirim ke pemilik kost', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengirim keluhan', kind: 'error' });
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleUploadKtp = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const uploaded = await uploadImageViaBff(file);
      setDocUrl(uploaded.url);
      toast({ title: 'Dokumen verifikasi terunggah', kind: 'success' });
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah dokumen', kind: 'error' });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSubmitOwnerVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingOwner(true);
    const composed = [ownerNote.trim(), docUrl ? `Dokumen Pendukung: ${docUrl}` : ''].filter(Boolean).join('\n');
    try {
      await bffFetch('/api/bff/api/v1/me/owner-verification', {
        method: 'POST',
        body: JSON.stringify({ submission_note: composed }),
      });
      setOwnerVerifStatus('PENDING');
      toast({
        title: 'Pengajuan Pemilik Kost Terkirim',
        description: 'Tim Admin akan memverifikasi pengajuan Anda.',
        kind: 'success',
      });
      await loadAccountActivity();
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal mengirim pengajuan', kind: 'error' });
    } finally {
      setSubmittingOwner(false);
    }
  };

  const normalizedAvatar = !avatarImgErr ? normalizeMediaUrl(avatarUrl) : null;
  const settingsHref = isOwnerPortal ? '/pemilik/pengaturan' : '/app/pengaturan';

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">
            {tab === 'stay'
              ? 'Kost Saya & Transaksi'
              : tab === 'owner'
                ? isOwnerPortal
                  ? 'Status Kemitraan Pemilik'
                  : 'Daftar Pemilik Kost'
                : 'Profil Saya'}
          </h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">
            {tab === 'stay'
              ? 'Pantau hunian aktif, riwayat booking, jadwal survei, dan tagihan Anda.'
              : tab === 'owner'
                ? isOwnerPortal
                  ? 'Pantau status verifikasi kemitraan dan akses portal pengelolaan properti.'
                  : 'Ajukan akun Pemilik Kost untuk mulai mendaftarkan dan mengelola properti Anda.'
                : 'Kelola identitas akun, foto profil, dan informasi kontak Anda.'}
          </p>
        </div>

        <Link
          href={settingsHref}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition w-full sm:w-auto"
        >
          <Lock className="h-3.5 w-3.5 text-[#790F13]" />
          Pengaturan Keamanan
        </Link>
      </div>

      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Identity Summary Card */}
          <aside className="lg:col-span-4 rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex items-center gap-4">
              {normalizedAvatar ? (
                <img
                  src={normalizedAvatar}
                  alt={nama || 'Avatar'}
                  onError={() => setAvatarImgErr(true)}
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover border border-[#E8E0D5] bg-[#F6F2EA]"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#790F13] text-2xl font-extrabold text-white shadow-sm">
                  {(nama || user?.nama || user?.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-base font-extrabold text-[#261B19] truncate">
                  {nama || user?.nama || 'Pengguna'}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge status={isOwnerRole(user?.role) ? 'PEMILIK' : user?.role || 'USER'} />
                  {user?.is_active !== false && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      Aktif
                    </span>
                  )}
                </div>
              </div>
            </div>

            <label className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:bg-[#FDF2F2] hover:text-[#790F13] transition">
              {uploadingAvatar ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#790F13]" />
                  <span>Mengunggah Foto...</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5 text-[#790F13]" />
                  <span>Ganti Foto Profil</span>
                </>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingAvatar}
                onChange={handleAvatarUpload}
                className="hidden"
              />
            </label>

            <dl className="divide-y divide-[#E8E0D5] border-t border-[#E8E0D5] pt-2 text-xs">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="inline-flex items-center gap-1.5 font-semibold text-[#5C4E4B]">
                  <Mail className="h-3.5 w-3.5 text-[#790F13]" />
                  Email
                </dt>
                <dd className="font-bold text-[#261B19] truncate text-right">{user?.email || '-'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="inline-flex items-center gap-1.5 font-semibold text-[#5C4E4B]">
                  <Phone className="h-3.5 w-3.5 text-[#790F13]" />
                  WhatsApp
                </dt>
                <dd className="font-bold text-[#261B19] tabular-nums text-right">
                  {noHp.trim() || 'Belum diisi'}
                </dd>
              </div>
            </dl>
          </aside>

          {/* Profile Form Card */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-8 rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5"
          >
            <div className="border-b border-[#E8E0D5] pb-4">
              <h2 className="text-base font-extrabold text-[#261B19]">Informasi Pribadi</h2>
              <p className="mt-0.5 text-xs text-[#5C4E4B]">
                Data ini ditampilkan kepada pemilik kost maupun calon penyewa saat chat dan booking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Alamat Email Akun</label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="h-11 w-full rounded-xl border border-[#E8E0D5] bg-[#F6F2EA] px-3.5 text-sm text-[#5C4E4B] cursor-not-allowed"
                />
                <p className="mt-1 text-[11px] text-[#6A5D5A]">
                  Email utama digunakan sebagai identitas masuk portal web dan aplikasi Android.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Nama lengkap Anda"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">No. HP / WhatsApp</label>
                <input
                  type="tel"
                  value={noHp}
                  onChange={(e) => setNoHp(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-[#5C4E4B]">Bio Singkat</label>
                <span className="text-[11px] font-semibold text-[#6A5D5A] tabular-nums">
                  {bio.length}/300
                </span>
              </div>
              <textarea
                rows={4}
                maxLength={300}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Contoh: Mahasiswa teknik / karyawan swasta mencari hunian tenang dekat kampus..."
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3.5 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E8E0D5] pt-4">
              <p className="text-xs text-[#6A5D5A]">
                Perubahan langsung tersinkron ke seluruh perangkat Anda.
              </p>
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl bg-[#790F13] px-6 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
              >
                {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'stay' && (
        <div className="space-y-6">
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A5D5A]">Tagihan Sewa</p>
                <p className="mt-1 text-2xl font-extrabold text-[#261B19] tabular-nums">{invoices.length}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <Receipt className="h-5 w-5" />
              </div>
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A5D5A]">Booking Kamar</p>
                <p className="mt-1 text-2xl font-extrabold text-[#261B19] tabular-nums">{bookings.length}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <FileText className="h-5 w-5" />
              </div>
            </div>
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6A5D5A]">Jadwal Survei</p>
                <p className="mt-1 text-2xl font-extrabold text-[#261B19] tabular-nums">{surveys.length}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                <CalendarCheck className="h-5 w-5" />
              </div>
            </div>
          </div>

          {/* Active Stay / Maintenance Ticket */}
          {myKost?.has_active_kost && (
            <div className="rounded-2xl border border-[#F0CECE] bg-white p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#790F13]">
                    Hunian Aktif Anda
                  </span>
                  <h2 className="text-lg font-extrabold text-[#261B19]">{myKost.kost?.name}</h2>
                  <p className="text-xs text-[#5C4E4B]">
                    {myKost.room?.name ? `Kamar: ${myKost.room.name}` : 'Penghuni Aktif'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitTicket} className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#261B19]">
                  <Wrench className="h-3.5 w-3.5 text-[#790F13]" />
                  Kirim Tiket Perbaikan / Keluhan Kamar
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    value={ticketCat}
                    onChange={(e) => setTicketCat(e.target.value)}
                    className="h-10 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-semibold focus:border-[#790F13] focus:outline-none"
                  >
                    <option value="Fasilitas">Fasilitas</option>
                    <option value="Listrik & Air">Listrik &amp; Air</option>
                    <option value="Kebersihan">Kebersihan</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                    placeholder="Judul keluhan singkat..."
                    className="sm:col-span-2 h-10 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs focus:border-[#790F13] focus:outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  placeholder="Rincian kendala..."
                  className="w-full rounded-xl border border-[#D8CEBF] bg-white p-3 text-xs focus:border-[#790F13] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingTicket}
                  className="inline-flex h-10 w-full sm:w-auto items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
                >
                  {submittingTicket ? 'Mengirim...' : 'Kirim Tiket Keluhan'}
                </button>
              </form>
            </div>
          )}

          {/* Invoices */}
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base font-extrabold text-[#261B19]">Tagihan Sewa &amp; Bukti Pembayaran</h2>
            {invoices.length === 0 ? (
              <p className="text-xs text-[#6A5D5A]">Belum ada tagihan sewa.</p>
            ) : (
              <div className="space-y-3">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] p-4 hover:border-[#C5B9A8] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-extrabold text-[#261B19] tabular-nums">
                          {inv.invoice_number}
                        </span>
                        <StatusBadge status={inv.status} />
                      </div>
                      <p className="text-sm font-bold text-[#261B19] mt-1 truncate">
                        {inv.nama_kost || `Kost #${inv.kost_id}`}
                      </p>
                      <p className="text-xs text-[#5C4E4B] tabular-nums">
                        Nominal: <strong className="text-[#790F13]">{formatRupiah(inv.amount)}</strong> · Jatuh Tempo:{' '}
                        {formatDateId(inv.due_date)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => setDetailInvoice(inv)}
                        className="inline-flex h-10 flex-1 sm:flex-initial shrink-0 items-center justify-center rounded-xl border border-[#E8C589] bg-[#FCF6EC] px-3.5 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2] transition"
                      >
                        Rincian Utilitas
                      </button>
                      {['BELUM_BAYAR', 'DITOLAK'].includes(String(inv.status).toUpperCase()) && (
                        <button
                          type="button"
                          onClick={() => setProofModalInvoice(inv)}
                          className="inline-flex h-10 flex-1 sm:flex-initial shrink-0 items-center justify-center rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
                        >
                          Unggah Bukti Bayar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bookings */}
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base font-extrabold text-[#261B19]">Riwayat Pengajuan Booking</h2>
            {bookings.length === 0 ? (
              <p className="text-xs text-[#6A5D5A]">Belum ada pengajuan booking.</p>
            ) : (
              <div className="space-y-3">
                {bookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E8E0D5] p-4 hover:border-[#C5B9A8] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-extrabold text-[#261B19] truncate">
                          {bk.nama_kost || `Kost #${bk.kost_id}`}
                        </p>
                        <StatusBadge status={bk.status} />
                      </div>
                      <p className="text-xs text-[#5C4E4B] mt-1 tabular-nums">
                        Masuk: {formatDateId(bk.check_in_date)} · {bk.duration_months} bulan ·{' '}
                        {formatRupiah(bk.total_amount)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                      {['LUNAS', 'SELESAI'].includes(bk.status) && (
                        <button
                          type="button"
                          onClick={() => handleOpenContract(bk.id)}
                          className="inline-flex h-9 flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-3.5 text-xs font-bold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          E-Contract
                        </button>
                      )}
                      {['MENUNGGU_KONFIRMASI', 'MENUNGGU_PEMBAYARAN'].includes(bk.status) && (
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(bk.id)}
                          className="inline-flex h-9 flex-1 sm:flex-initial items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3.5 text-xs font-bold text-red-700 hover:bg-red-100 transition"
                        >
                          Batalkan
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Surveys */}
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-4">
            <h2 className="text-base font-extrabold text-[#261B19] flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-[#790F13]" />
              Jadwal Survei Lokasi
            </h2>
            {surveys.length === 0 ? (
              <p className="text-xs text-[#6A5D5A]">Belum ada jadwal survei.</p>
            ) : (
              <div className="space-y-3">
                {surveys.map((sv) => (
                  <div
                    key={sv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[#E8E0D5] p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#261B19] truncate">
                        {sv.nama_kost || `Kost #${sv.kost_id}`}
                      </p>
                      <p className="text-xs text-[#5C4E4B]">Jadwal: {formatDateId(sv.jadwal, true)}</p>
                      {sv.status === 'DIKONFIRMASI' && sv.qr_token && (
                        <div className="mt-2 rounded-lg border border-[#E8C589] bg-[#FFFBF1] p-3 text-xs text-[#261B19]">
                          <p className="font-extrabold text-[#790F13]">Tiket Check-In Survei</p>
                          <div className="mt-2 flex items-center gap-3">
                            <div className="rounded bg-white p-1.5"><QRCode value={sv.qr_token} size={96} /></div>
                            <div className="min-w-0"><p className="break-all font-mono text-[10px]">{sv.qr_token}</p><p className="mt-1 text-[10px] text-[#6A5D5A]">Tunjukkan QR ini kepada pemilik saat tiba di lokasi.</p></div>
                          </div>
                        </div>
                      )}
                      {sv.checked_in_at && <p className="mt-1 text-xs font-bold text-emerald-700">Kedatangan tercatat: {formatDateId(sv.checked_in_at, true)}</p>}
                    </div>
                    <StatusBadge status={sv.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'owner' && (
        <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 shadow-sm space-y-5 max-w-4xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8E0D5] pb-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#261B19] flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#790F13]" />
                Kemitraan Pemilik Kost
              </h2>
              <p className="text-xs text-[#5C4E4B]">
                Kelola properti kost Anda langsung dari Dashboard Pemilik setelah diverifikasi Admin.
              </p>
            </div>
            <StatusBadge status={isOwnerRole(user?.role) ? 'APPROVED' : ownerVerifStatus} />
          </div>

          {isOwnerRole(user?.role) ? (
            <div className="space-y-4">
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
                Akun Anda sudah memiliki akses Pemilik Kost penuh! Anda bisa menambah properti, mengatur kamar, dan menanggapi booking dari penyewa.
              </p>
              <Link
                href="/pemilik"
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                Buka Dashboard Pemilik Kost
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : ownerVerifStatus === 'PENDING' ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
              Pengajuan verifikasi Pemilik Kost Anda sedang dalam antrean peninjauan Admin. Kami akan mengirimkan notifikasi segera setelah disetujui.
            </div>
          ) : (
            <form onSubmit={handleSubmitOwnerVerification} className="space-y-4">
              {ownerRevisionNote && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-xs font-semibold text-orange-950">
                  Catatan Admin sebelumnya: {ownerRevisionNote}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">
                  Foto KTP / Surat Bukti Kepemilikan Properti
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-bold hover:border-[#790F13] hover:bg-[#F6F2EA] transition">
                    {uploadingDoc ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#790F13]" />
                        <span>Mengunggah...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4 text-[#790F13]" />
                        <span>Unggah Foto Dokumen</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingDoc}
                      onChange={handleUploadKtp}
                      className="hidden"
                    />
                  </label>
                  {docUrl && (
                    <a
                      href={normalizeMediaUrl(docUrl) || docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-[#790F13] underline"
                    >
                      Lihat Dokumen Terunggah
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">
                  Informasi Properti &amp; Nomor WhatsApp Aktif
                </label>
                <textarea
                  rows={4}
                  required
                  value={ownerNote}
                  onChange={(e) => setOwnerNote(e.target.value)}
                  placeholder="Sebutkan nama usaha kost Anda, alamat properti, jumlah kamar, dan nomor WhatsApp aktif..."
                  className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3.5 text-sm focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
                />
              </div>

              <button
                type="submit"
                disabled={submittingOwner}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl bg-[#790F13] px-6 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
              >
                {submittingOwner ? 'Mengirim Pengajuan...' : 'Ajukan Verifikasi Pemilik Kost'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Proof Modal */}
      <Modal
        open={Boolean(proofModalInvoice)}
        onClose={() => setProofModalInvoice(null)}
        title="Unggah Bukti Pembayaran"
        subtitle={proofModalInvoice?.invoice_number}
      >
        <form onSubmit={handleSubmitProof} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Foto Struk / Bukti Transfer</label>
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-bold hover:bg-[#F6F2EA] transition">
              {uploadingProof ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-[#790F13]" />
                  <span>Mengunggah...</span>
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 text-[#790F13]" />
                  <span>Pilih Gambar Bukti Transfer</span>
                </>
              )}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingProof}
                onChange={handleUploadProofFile}
                className="hidden"
              />
            </label>
            {proofUrl && (
              <img
                src={normalizeMediaUrl(proofUrl) || proofUrl}
                alt="Preview bukti"
                className="mt-3 max-h-48 rounded-xl border border-[#E8E0D5]"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1.5">Catatan Transfer</label>
            <input
              type="text"
              value={proofNote}
              onChange={(e) => setProofNote(e.target.value)}
              placeholder="Contoh: Transfer BCA a.n. Rina"
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            disabled={submittingProof || !proofUrl}
            className="flex h-11 w-full items-center justify-center rounded-xl bg-[#790F13] text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50 transition"
          >
            {submittingProof ? 'Mengirim...' : 'Kirim Bukti Pembayaran'}
          </button>
        </form>
      </Modal>

      {/* Contract Modal */}
      <Modal
        open={Boolean(contractData)}
        onClose={() => setContractData(null)}
        title="Kontrak Sewa Digital (E-Contract)"
        subtitle={String(contractData?.contract_number || '')}
      >
        {contractData && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#5C4E4B]">
            <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3 sm:col-span-2">
              <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Properti Kost</p>
              <p className="font-extrabold text-[#261B19]">{String(contractData.kost_name || '-')}</p>
              <p className="text-xs mt-0.5">{String(contractData.kost_address || '-')}</p>
            </div>
            <div className="rounded-xl border border-[#E8E0D5] p-3">
              <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Kamar &amp; Durasi</p>
              <p className="font-bold text-[#261B19]">{String(contractData.room_name || '-')}</p>
              <p className="text-xs mt-0.5">
                {String(contractData.check_in_date || '-')} ({String(contractData.duration_months || '-')} bln)
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E0D5] p-3">
              <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Tarif Bulanan</p>
              <p className="font-extrabold text-[#790F13] tabular-nums">
                {formatRupiah(Number(contractData.monthly_price || 0))}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E0D5] p-3">
              <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Penyewa</p>
              <p className="font-bold text-[#261B19]">{String(contractData.tenant_name || '-')}</p>
              <p className="text-xs mt-0.5 tabular-nums">{String(contractData.tenant_phone || '-')}</p>
            </div>
            <div className="rounded-xl border border-[#E8E0D5] p-3">
              <p className="text-[11px] font-bold uppercase text-[#6A5D5A]">Pemilik</p>
              <p className="font-bold text-[#261B19]">{String(contractData.owner_name || '-')}</p>
              <p className="text-xs mt-0.5 tabular-nums">{String(contractData.owner_phone || '-')}</p>
            </div>
            <div className="sm:col-span-2 pt-2">
              <Link
                href="/app/kontrak"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                <FileText className="h-4 w-4" />
                Buka Halaman Tanda Tangan &amp; Perpanjangan E-Contract
              </Link>
            </div>
          </div>
        )}
      </Modal>
      <InvoiceLineItemsModal
        invoice={detailInvoice}
        onClose={() => setDetailInvoice(null)}
      />
    </div>
  );
}

export default function AppProfilPage() {
  return (
    <Suspense fallback={<LoadingSpinner label="Memuat profil..." />}>
      <AppProfilInner />
    </Suspense>
  );
}
