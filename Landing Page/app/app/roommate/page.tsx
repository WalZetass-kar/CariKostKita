'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  MapPin,
  GraduationCap,
  BedDouble,
  MessageCircle,
  RotateCcw,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { formatRupiah } from '@/lib/slug';
import { CardSkeleton, EmptyState } from '@/components/ui/Primitives';
import { Modal } from '@/components/ui/Modal';
import type { RoommateGroup, RoommatePost } from '@/lib/types';

const CAMPUS_CHIPS = [
  { key: '', label: 'Semua Kampus' },
  { key: 'UNRI', label: 'UNRI' },
  { key: 'UIN', label: 'UIN Suska' },
  { key: 'UIR', label: 'UIR' },
  { key: 'PCR', label: 'PCR' },
  { key: 'UMRI', label: 'UMRI' },
  { key: 'UNILAK', label: 'Unilak' },
  { key: 'LP3I', label: 'LP3I Pekanbaru' },
];

const BUDGET_PRESETS = [
  { key: '', label: 'Semua Budget' },
  { key: '450000', label: '<= Rp 450 rb' },
  { key: '550000', label: '<= Rp 550 rb' },
  { key: '750000', label: '<= Rp 750 rb' },
];

export default function SeekerRoommatePage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [posts, setPosts] = useState<RoommatePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [campus, setCampus] = useState('');
  const [gender, setGender] = useState<'' | 'PUTRA' | 'PUTRI'>('');
  const [maxBudget, setMaxBudget] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');

  // Modal Pasang Iklan Roommate
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [formCampus, setFormCampus] = useState('UNRI Panam');
  const [faculty, setFaculty] = useState('');
  const [formGender, setFormGender] = useState<'PUTRA' | 'PUTRI'>('PUTRA');
  const [budget, setBudget] = useState('500000');
  const [targetArea, setTargetArea] = useState('');
  const [roomType, setRoomType] = useState('');
  const [description, setDescription] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sleepSchedule, setSleepSchedule] = useState('FLEXIBLE');
  const [cleanlinessLevel, setCleanlinessLevel] = useState('3');
  const [smokingPreference, setSmokingPreference] = useState('NO_SMOKING');
  const [guestPreference, setGuestPreference] = useState('WITH_NOTICE');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupArea, setGroupArea] = useState('');
  const [groupRent, setGroupRent] = useState('1000000');
  const [groupCapacity, setGroupCapacity] = useState('2');
  const [myGroups, setMyGroups] = useState<RoommateGroup[]>([]);
  const [compatibility, setCompatibility] = useState<Record<string, number | null>>({});

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(searchQ.trim()), 250);
    return () => clearTimeout(t);
  }, [searchQ]);

  const loadRoommates = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const sp = new URLSearchParams();
      if (campus) sp.set('campus', campus);
      if (gender) sp.set('gender', gender);
      if (maxBudget) sp.set('max_budget', maxBudget);
      if (debouncedQ) sp.set('q', debouncedQ);
      sp.set('page_size', '50');
      const json = await bffFetch<{ data?: RoommatePost[] }>(
        `/api/bff/api/v1/roommates?${sp.toString()}`
      );
      setPosts(Array.isArray(json?.data) ? json.data : []);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : 'Gagal memuat daftar pencari teman sekamar.'
      );
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [campus, gender, maxBudget, debouncedQ]);

  useEffect(() => {
    void loadRoommates();
  }, [loadRoommates]);

  const loadMyGroups = useCallback(async () => {
    if (!user) return;
    try {
      const json = await bffFetch<{ data?: RoommateGroup[] }>('/api/bff/api/v1/roommates/groups/mine');
      setMyGroups(Array.isArray(json.data) ? json.data : []);
    } catch {
      setMyGroups([]);
    }
  }, [user]);

  useEffect(() => { void loadMyGroups(); }, [loadMyGroups]);

  const openCreateModal = () => {
    setName((prev) => prev || user?.nama || '');
    setWhatsapp((prev) => prev || user?.no_hp || '');
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericBudget = Number(budget.replace(/\D/g, ''));
    if (name.trim().length < 2) {
      toast({ title: 'Masukkan nama lengkap minimal 2 karakter', kind: 'error' });
      return;
    }
    if (formCampus.trim().length < 2) {
      toast({ title: 'Masukkan nama kampus tujuan', kind: 'error' });
      return;
    }
    if (!Number.isFinite(numericBudget) || numericBudget < 100000) {
      toast({ title: 'Budget patungan minimal Rp 100.000', kind: 'error' });
      return;
    }
    if (targetArea.trim().length < 3) {
      toast({ title: 'Masukkan area atau jalan target kost', kind: 'error' });
      return;
    }
    if (description.trim().length < 10) {
      toast({ title: 'Tuliskan kriteria teman sekamar minimal 10 karakter', kind: 'error' });
      return;
    }
    if (whatsapp.replace(/\D/g, '').length < 8) {
      toast({ title: 'Masukkan nomor WhatsApp yang aktif', kind: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      await bffFetch('/api/bff/api/v1/roommates', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          campus: formCampus.trim(),
          faculty: faculty.trim() || null,
          gender: formGender,
          budget: numericBudget,
          target_area: targetArea.trim(),
          room_type: roomType.trim() || null,
          description: description.trim(),
          contact_whatsapp: whatsapp.trim(),
          sleep_schedule: sleepSchedule,
          cleanliness_level: Number(cleanlinessLevel),
          smoking_preference: smokingPreference,
          guest_preference: guestPreference,
        }),
      });
      toast({ title: 'Iklan teman sekamar berhasil diterbitkan!', kind: 'success' });
      setModalOpen(false);
      setTargetArea('');
      setRoomType('');
      setDescription('');
      await loadRoommates();
    } catch (err) {
      const msg =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Gagal menerbitkan iklan teman sekamar.';
      toast({ title: msg, kind: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await bffFetch('/api/bff/api/v1/roommates/groups', { method: 'POST', body: JSON.stringify({
        name: groupName.trim(), target_area: groupArea.trim() || null,
        monthly_rent_estimate: Number(groupRent), max_members: Number(groupCapacity),
      }) });
      toast({ title: 'Grup patungan dibuat. Bagikan kode undangannya.', kind: 'success' });
      setGroupName(''); setGroupArea(''); setGroupModalOpen(false); await loadMyGroups();
    } catch (err) { toast({ title: err instanceof Error ? err.message : 'Grup gagal dibuat.', kind: 'error' }); }
  };

  const joinGroup = async () => {
    try {
      await bffFetch('/api/bff/api/v1/roommates/groups/join', { method: 'POST', body: JSON.stringify({ invite_code: joinCode.trim() }) });
      toast({ title: 'Berhasil bergabung ke grup patungan.', kind: 'success' });
      setJoinCode(''); await loadMyGroups();
    } catch (err) { toast({ title: err instanceof Error ? err.message : 'Tidak dapat bergabung.', kind: 'error' }); }
  };

  const checkCompatibility = async (postId: string) => {
    try {
      const json = await bffFetch<{ data?: { score?: number | null } }>(`/api/bff/api/v1/roommates/matches/${postId}`);
      setCompatibility((current) => ({ ...current, [postId]: json.data?.score ?? null }));
    } catch (err) {
      toast({ title: err instanceof Error ? err.message : 'Skor belum tersedia.', kind: 'error' });
    }
  };

  const resetFilters = () => {
    setCampus('');
    setGender('');
    setMaxBudget('');
    setSearchQ('');
  };

  const buildWaUrl = (p: RoommatePost) => {
    const clean = String(p.contact_whatsapp || '')
      .replace(/^0/, '62')
      .replace(/\D/g, '');
    const msg = `Halo ${p.name}, saya melihat iklan Cari Teman Sekamar kamu di CariKostKita (${p.campus} - target area ${p.target_area}). Boleh ngobrol soal patungan kost?`;
    return `https://wa.me/${clean}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-6">
      {/* Banner Header */}
      <div className="relative overflow-hidden rounded-3xl border border-[#4B0B0E] bg-gradient-to-br from-[#790F13] via-[#5F0C0F] to-[#3A090B] p-6 sm:p-7 text-white shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-[#E8C589]">
              <Users className="h-3.5 w-3.5" />
              Teman Sekamar Pekanbaru
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Cari Teman Sekamar (Roommate)
            </h1>
            <p className="text-sm text-[#F8E5E5]/90 leading-relaxed">
              Patungan biaya kost hingga 50% bersama sesama mahasiswa atau pekerja di area UNRI Panam, UIR Marpoyan, UIN Suska, dan PCR — tersinkron langsung dengan aplikasi Android.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-white to-[#FDF2DC] px-5 py-2.5 text-sm font-extrabold text-[#790F13] shadow-sm hover:brightness-95 transition"
          >
            <Plus className="h-4 w-4" />
            Pasang Iklan Roommate
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="text-base font-extrabold text-[#261B19]">Grup patungan saya</h2><p className="mt-1 text-xs text-[#6A5D5A]">Buat grup 2-6 orang dan bagi estimasi sewa secara otomatis.</p></div>
          <button type="button" onClick={() => setGroupModalOpen(true)} className="min-h-[42px] rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5E0A0E] transition">Kelola grup</button>
        </div>
        {myGroups.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2">{myGroups.map((group) => <div key={group.id} className="rounded-xl bg-[#FCFAF5] border border-[#E8E0D5] p-3 text-sm"><p className="font-extrabold text-[#261B19]">{group.name} <span className="text-xs text-[#790F13]">{group.member_count}/{group.max_members}</span></p><p className="mt-1 text-xs text-[#6A5D5A]">Patungan {formatRupiah(group.estimated_share_per_member)} / orang | Kode: <span className="font-bold text-[#790F13]">{group.invite_code}</span></p></div>)}</div>}
      </section>

      {/* Filter Bar */}
      <div className="rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Cari nama, kampus, fakultas, area, atau kriteria..."
              aria-label="Cari teman sekamar"
              className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-10 pr-4 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none"
            />
          </div>
          <select
            value={maxBudget}
            onChange={(e) => setMaxBudget(e.target.value)}
            aria-label="Filter batas budget patungan"
            className="h-11 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:outline-none"
          >
            {BUDGET_PRESETS.map((b) => (
              <option key={b.key || 'all'} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
          {(campus || gender || maxBudget || searchQ) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D8CEBF] px-4 text-xs font-bold text-[#261B19] hover:bg-[#F6F2EA] transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CAMPUS_CHIPS.map((c) => {
            const active = campus === c.key;
            return (
              <button
                key={c.key || 'all'}
                type="button"
                onClick={() => setCampus(active && c.key !== '' ? '' : c.key)}
                className={`inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-xs font-extrabold transition ${
                  active
                    ? 'border-[#790F13] bg-[#790F13] text-white'
                    : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13]'
                }`}
              >
                {c.label}
              </button>
            );
          })}
          <span className="mx-1 h-4 w-px bg-[#E8E0D5]" aria-hidden="true" />
          {(['PUTRA', 'PUTRI'] as const).map((g) => {
            const active = gender === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGender(active ? '' : g)}
                className={`inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-xs font-extrabold transition ${
                  active
                    ? 'border-[#790F13] bg-[#790F13] text-white'
                    : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13]'
                }`}
              >
                {g === 'PUTRA' ? 'Putra' : 'Putri'}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <CardSkeleton count={6} />
      ) : fetchError ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F0CECE] bg-[#FDF2F2] p-6 text-center space-y-3"
        >
          <p className="text-sm font-bold text-[#790F13]">{fetchError}</p>
          <button
            type="button"
            onClick={() => void loadRoommates()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          title="Belum ada pencari teman sekamar yang cocok"
          description="Coba ubah filter kampus atau budget, atau pasang iklan Anda sendiri supaya teman sekamar yang sesuai dapat menghubungi Anda."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white"
            >
              <Plus className="h-4 w-4" />
              Pasang Iklan Sekarang
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {posts.map((post) => {
            const initial = (post.name || 'R').slice(0, 1).toUpperCase();
            const isPutri = post.gender === 'PUTRI';
            return (
              <article
                key={post.id}
                className="flex flex-col rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm hover:border-[#C5B9A8] transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] border border-[#F0CECE] text-base font-extrabold text-[#790F13]">
                      {initial}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-[#261B19] truncate">
                        {post.name}
                      </h2>
                      <p className="text-xs text-[#6A5D5A] truncate">
                        {post.faculty || 'Mahasiswa / Pekerja'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${
                      isPutri
                        ? 'border-pink-200 bg-pink-50 text-pink-800'
                        : 'border-sky-200 bg-sky-50 text-sky-800'
                    }`}
                  >
                    {isPutri ? 'Putri' : 'Putra'}
                  </span>
                </div>

                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#FDF2F2] px-2.5 py-1 text-xs font-extrabold text-[#790F13]">
                    <GraduationCap className="h-3.5 w-3.5" />
                    {post.campus}
                  </span>
                  {post.room_type && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
                      <BedDouble className="h-3.5 w-3.5" />
                      {post.room_type}
                    </span>
                  )}
                </div>

                <p className="mt-3 flex items-start gap-1.5 text-xs font-semibold text-[#5C4E4B]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#790F13] mt-0.5" />
                  <span className="line-clamp-2">{post.target_area}</span>
                </p>

                <p className="mt-2.5 text-sm text-[#261B19] leading-relaxed line-clamp-4 flex-1">
                  {post.description}
                </p>

                <div className="mt-4 pt-3.5 border-t border-[#E8E0D5] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#6A5D5A]">Budget patungan</p>
                    <p className="text-base font-extrabold text-[#790F13] tabular-nums">
                      {formatRupiah(post.budget)}
                      <span className="text-xs font-semibold text-[#6A5D5A]"> / bln</span>
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => void checkCompatibility(post.id)} className="min-h-[44px] rounded-xl border border-[#790F13] px-3 text-xs font-extrabold text-[#790F13]">
                      {Object.prototype.hasOwnProperty.call(compatibility, post.id) ? (compatibility[post.id] == null ? 'Lengkapi profil' : `${compatibility[post.id]}% cocok`) : 'Cek cocok'}
                    </button>
                    <a href={buildWaUrl(post)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#15803D] px-4 text-xs font-extrabold text-white hover:bg-[#166534] transition"><MessageCircle className="h-4 w-4" />Hubungi</a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Pasang Iklan Teman Sekamar */}
      <Modal
        open={modalOpen}
        onClose={() => !submitting && setModalOpen(false)}
        title="Pasang Iklan Cari Teman Sekamar"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-name" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Nama Lengkap *
              </label>
              <input
                id="rm-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama panggilan / lengkap"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="rm-campus" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Kampus / Tujuan Area *
              </label>
              <input
                id="rm-campus"
                type="text"
                required
                minLength={2}
                value={formCampus}
                onChange={(e) => setFormCampus(e.target.value)}
                placeholder="Misal: UNRI Panam"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label htmlFor="rm-sleep" className="block text-xs font-bold text-[#5C4E4B] mb-1">Jam istirahat</label><select id="rm-sleep" value={sleepSchedule} onChange={(e) => setSleepSchedule(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"><option value="EARLY">Lebih awal</option><option value="FLEXIBLE">Fleksibel</option><option value="NIGHT">Aktif malam</option></select></div>
            <div><label htmlFor="rm-clean" className="block text-xs font-bold text-[#5C4E4B] mb-1">Standar kebersihan</label><select id="rm-clean" value={cleanlinessLevel} onChange={(e) => setCleanlinessLevel(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"><option value="1">Santai</option><option value="3">Sedang</option><option value="5">Sangat rapi</option></select></div>
            <div><label htmlFor="rm-smoke" className="block text-xs font-bold text-[#5C4E4B] mb-1">Preferensi merokok</label><select id="rm-smoke" value={smokingPreference} onChange={(e) => setSmokingPreference(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"><option value="NO_SMOKING">Tidak merokok</option><option value="OUTDOOR_ONLY">Di luar kamar</option><option value="FLEXIBLE">Fleksibel</option></select></div>
            <div><label htmlFor="rm-guest" className="block text-xs font-bold text-[#5C4E4B] mb-1">Aturan tamu</label><select id="rm-guest" value={guestPreference} onChange={(e) => setGuestPreference(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"><option value="RARELY">Jarang bawa tamu</option><option value="WITH_NOTICE">Izin terlebih dahulu</option><option value="FLEXIBLE">Fleksibel</option></select></div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-faculty" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Fakultas / Pekerjaan
              </label>
              <input
                id="rm-faculty"
                type="text"
                value={faculty}
                onChange={(e) => setFaculty(e.target.value)}
                placeholder="Misal: Teknik Informatika - Sem 3"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <div>
              <span className="block text-xs font-bold text-[#5C4E4B] mb-1">Preferensi *</span>
              <div className="grid grid-cols-2 gap-2">
                {(['PUTRA', 'PUTRI'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setFormGender(g)}
                    className={`min-h-[44px] rounded-xl border text-xs font-extrabold transition ${
                      formGender === g
                        ? 'border-[#790F13] bg-[#790F13] text-white'
                        : 'border-[#D8CEBF] bg-[#FCFAF5] text-[#5C4E4B]'
                    }`}
                  >
                    {g === 'PUTRA' ? 'Putra' : 'Putri'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-budget" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Budget Patungan / Orang (Rp) *
              </label>
              <input
                id="rm-budget"
                type="number"
                required
                min={100000}
                step={50000}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm tabular-nums focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="rm-wa" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Nomor WhatsApp Aktif *
              </label>
              <input
                id="rm-wa"
                type="tel"
                required
                minLength={8}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm tabular-nums focus:border-[#790F13] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-area" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Target Area Kost *
              </label>
              <input
                id="rm-area"
                type="text"
                required
                minLength={3}
                value={targetArea}
                onChange={(e) => setTargetArea(e.target.value)}
                placeholder="Misal: Jl. Binawidya / Panam"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="rm-spec" className="block text-xs font-bold text-[#5C4E4B] mb-1">
                Spesifikasi Kamar Dicari
              </label>
              <input
                id="rm-spec"
                type="text"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                placeholder="Misal: KM Dalam & Wi-Fi"
                className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm focus:border-[#790F13] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rm-desc" className="block text-xs font-bold text-[#5C4E4B] mb-1">
              Kriteria &amp; Deskripsi Tambahan *
            </label>
            <textarea
              id="rm-desc"
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ceritakan kebiasaan harian, kriteria teman sekamar, atau detail kost incaran..."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm focus:border-[#790F13] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[44px] rounded-xl border border-[#D8CEBF] px-4 text-xs font-bold text-[#5C4E4B] hover:bg-[#F6F2EA]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
            >
              {submitting ? 'Menerbitkan...' : 'Terbitkan Iklan Sekarang'}
            </button>
          </div>
        </form>
      </Modal>
      <Modal open={groupModalOpen} onClose={() => setGroupModalOpen(false)} title="Grup Patungan" maxWidthClass="max-w-md">
        <form onSubmit={createGroup} className="space-y-3">
          <div>
            <label htmlFor="rm-group-name" className="block text-xs font-bold text-[#5C4E4B] mb-1">Nama grup</label>
            <input id="rm-group-name" required minLength={2} value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Mis. Patungan Kontrakan UNRI" className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="rm-group-area" className="block text-xs font-bold text-[#5C4E4B] mb-1">Target area (opsional)</label>
            <input id="rm-group-area" value={groupArea} onChange={(e) => setGroupArea(e.target.value)} placeholder="Mis. Panam / HR Soebrantas" className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rm-group-rent" className="block text-xs font-bold text-[#5C4E4B] mb-1">Estimasi sewa / bulan</label>
              <input id="rm-group-rent" required type="number" min="0" value={groupRent} onChange={(e) => setGroupRent(e.target.value)} placeholder="1000000" className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm" />
            </div>
            <div>
              <label htmlFor="rm-group-cap" className="block text-xs font-bold text-[#5C4E4B] mb-1">Kapasitas anggota</label>
              <select id="rm-group-cap" value={groupCapacity} onChange={(e) => setGroupCapacity(e.target.value)} className="min-h-[44px] w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm"><option value="2">2 anggota</option><option value="3">3 anggota</option><option value="4">4 anggota</option><option value="5">5 anggota</option><option value="6">6 anggota</option></select>
            </div>
          </div>
          <button type="submit" className="min-h-[44px] w-full rounded-xl bg-[#790F13] text-xs font-extrabold text-white hover:bg-[#5E0A0E] transition">Buat grup</button>
        </form>
        <div className="my-4 border-t border-[#E8E0D5]" />
        <label htmlFor="rm-join-code" className="block text-xs font-bold text-[#5C4E4B] mb-1">Gabung grup dengan kode undangan</label>
        <div className="flex gap-2"><input id="rm-join-code" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Kode undangan" className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm" /><button type="button" onClick={() => void joinGroup()} disabled={!joinCode.trim()} className="min-h-[44px] rounded-xl border border-[#790F13] px-4 text-xs font-extrabold text-[#790F13] disabled:opacity-50">Gabung</button></div>
      </Modal>
    </div>
  );
}
