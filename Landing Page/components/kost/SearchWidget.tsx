'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, MapPin, Banknote, SlidersHorizontal, ChevronDown, AlertCircle } from 'lucide-react';

export function SearchWidget({
  targetPath = '/cari',
  initialQ = '',
  compact = false,
  variant,
}: {
  targetPath?: string;
  initialQ?: string;
  compact?: boolean;
  variant?: 'hero' | 'wide';
}) {
  const resolvedVariant = variant ?? (compact ? 'hero' : 'wide');
  const router = useRouter();
  const baseId = useId();
  const qId = `${baseId}-q`;
  const minId = `${baseId}-min`;
  const maxId = `${baseId}-max`;
  const typeId = `${baseId}-type`;

  const [q, setQ] = useState(initialQ);
  const [hargaMin, setHargaMin] = useState('');
  const [hargaMax, setHargaMax] = useState('');
  const [tipeKost, setTipeKost] = useState('ALL');
  const [priceError, setPriceError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const min = Number(hargaMin);
    const max = Number(hargaMax);
    if (hargaMin.trim() && hargaMax.trim() && Number.isFinite(min) && Number.isFinite(max) && min > max) {
      setPriceError('Harga minimum tidak boleh lebih besar dari harga maksimum.');
      setShaking(true);
      window.setTimeout(() => setShaking(false), 500);
      return;
    }
    setPriceError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (hargaMin.trim()) params.set('harga_min', hargaMin.trim());
    if (hargaMax.trim()) params.set('harga_max', hargaMax.trim());
    if (tipeKost && tipeKost !== 'ALL') params.set('tipe_kost', tipeKost);
    const qs = params.toString();
    router.push(qs ? `${targetPath}?${qs}` : targetPath);
  };

  const clearPriceError = () => {
    if (priceError) setPriceError(null);
  };

  if (resolvedVariant === 'hero') {
    return (
      <form
        onSubmit={handleSubmit}
        noValidate
        className={`rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 shadow-lg text-[#261B19] ${shaking ? 'ckk-shake-burst' : ''}`}
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <label htmlFor={qId} className="sr-only">
              Lokasi, kampus, atau nama kost
            </label>
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
            <input
              id={qId}
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari lokasi, kampus, atau nama kost..."
              className="h-12 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-10 pr-4 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#790F13] px-6 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition shadow-sm whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            <span>Cari Kost</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label
              htmlFor={minId}
              className="block text-xs font-bold text-[#5C4E4B] mb-1 whitespace-nowrap"
            >
              Harga Min (Rp)
            </label>
            <div className="relative">
              <Banknote className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
              <input
                id={minId}
                type="number"
                min={0}
                step={50000}
                value={hargaMin}
                aria-invalid={Boolean(priceError)}
                onChange={(e) => {
                  setHargaMin(e.target.value);
                  clearPriceError();
                }}
                placeholder="500000"
                className={`h-11 w-full rounded-xl border bg-[#FCFAF5] pl-9 pr-3 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:bg-white focus:outline-none focus:ring-2 tabular-nums transition ${
                  priceError
                    ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15'
                    : 'border-[#D8CEBF] focus:border-[#790F13] focus:ring-[#790F13]/15'
                }`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={maxId}
              className="block text-xs font-bold text-[#5C4E4B] mb-1 whitespace-nowrap"
            >
              Harga Max (Rp)
            </label>
            <div className="relative">
              <Banknote className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
              <input
                id={maxId}
                type="number"
                min={0}
                step={50000}
                value={hargaMax}
                aria-invalid={Boolean(priceError)}
                onChange={(e) => {
                  setHargaMax(e.target.value);
                  clearPriceError();
                }}
                placeholder="2000000"
                className={`h-11 w-full rounded-xl border bg-[#FCFAF5] pl-9 pr-3 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:bg-white focus:outline-none focus:ring-2 tabular-nums transition ${
                  priceError
                    ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15'
                    : 'border-[#D8CEBF] focus:border-[#790F13] focus:ring-[#790F13]/15'
                }`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={typeId}
              className="block text-xs font-bold text-[#5C4E4B] mb-1 whitespace-nowrap"
            >
              Tipe Kost
            </label>
            <div className="relative">
              <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
              <select
                id={typeId}
                value={tipeKost}
                onChange={(e) => setTipeKost(e.target.value)}
                className="h-11 w-full appearance-none rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-9 pr-9 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
              >
                <option value="ALL">Semua Tipe</option>
                <option value="PUTRA">Khusus Putra</option>
                <option value="PUTRI">Khusus Putri</option>
                <option value="CAMPUR">Campur</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C4E4B]" />
            </div>
          </div>
        </div>

        {priceError && (
          <p
            role="alert"
            className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-[#991B1B]"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{priceError}</span>
          </p>
        )}
      </form>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={`rounded-2xl border border-[#E8E0D5] bg-white p-4 sm:p-5 shadow-sm text-[#261B19] ${shaking ? 'ckk-shake-burst' : ''}`}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-12 items-end">
        <div className="sm:col-span-2 xl:col-span-4">
          <label
            htmlFor={qId}
            className="block text-xs font-bold text-[#5C4E4B] mb-1.5 whitespace-nowrap"
          >
            Lokasi atau Nama Kost
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
            <input
              id={qId}
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Contoh: Panam, UNRI, UIR, Sukajadi..."
              className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-9 pr-3 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            />
          </div>
        </div>

        <div className="xl:col-span-2">
          <label
            htmlFor={minId}
            className="block text-xs font-bold text-[#5C4E4B] mb-1.5 whitespace-nowrap"
          >
            Harga Min (Rp)
          </label>
          <div className="relative">
            <Banknote className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
            <input
              id={minId}
              type="number"
              min={0}
              step={50000}
              value={hargaMin}
              aria-invalid={Boolean(priceError)}
              onChange={(e) => {
                setHargaMin(e.target.value);
                clearPriceError();
              }}
              placeholder="500000"
              className={`h-11 w-full rounded-xl border bg-[#FCFAF5] pl-9 pr-3 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:bg-white focus:outline-none focus:ring-2 tabular-nums transition ${
                priceError
                  ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15'
                  : 'border-[#D8CEBF] focus:border-[#790F13] focus:ring-[#790F13]/15'
              }`}
            />
          </div>
        </div>

        <div className="xl:col-span-2">
          <label
            htmlFor={maxId}
            className="block text-xs font-bold text-[#5C4E4B] mb-1.5 whitespace-nowrap"
          >
            Harga Max (Rp)
          </label>
          <div className="relative">
            <Banknote className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
            <input
              id={maxId}
              type="number"
              min={0}
              step={50000}
              value={hargaMax}
              aria-invalid={Boolean(priceError)}
              onChange={(e) => {
                setHargaMax(e.target.value);
                clearPriceError();
              }}
              placeholder="2000000"
              className={`h-11 w-full rounded-xl border bg-[#FCFAF5] pl-9 pr-3 text-sm font-medium text-[#261B19] placeholder:text-[#6A5D5A] focus:bg-white focus:outline-none focus:ring-2 tabular-nums transition ${
                priceError
                  ? 'border-[#B91C1C] focus:border-[#B91C1C] focus:ring-[#B91C1C]/15'
                  : 'border-[#D8CEBF] focus:border-[#790F13] focus:ring-[#790F13]/15'
              }`}
            />
          </div>
        </div>

        <div className="xl:col-span-2">
          <label
            htmlFor={typeId}
            className="block text-xs font-bold text-[#5C4E4B] mb-1.5 whitespace-nowrap"
          >
            Tipe Kost
          </label>
          <div className="relative">
            <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6A5D5A]" />
            <select
              id={typeId}
              value={tipeKost}
              onChange={(e) => setTipeKost(e.target.value)}
              className="h-11 w-full appearance-none rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-9 pr-9 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
            >
              <option value="ALL">Semua Tipe</option>
              <option value="PUTRA">Khusus Putra</option>
              <option value="PUTRI">Khusus Putri</option>
              <option value="CAMPUR">Campur</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C4E4B]" />
          </div>
        </div>

        <div className="xl:col-span-2">
          <button
            type="submit"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition shadow-sm whitespace-nowrap"
          >
            <Search className="h-4 w-4" />
            <span>Cari Kost</span>
          </button>
        </div>
      </div>

      {priceError && (
        <p
          role="alert"
          className="mt-2.5 flex items-center gap-1.5 text-xs font-bold text-[#991B1B]"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{priceError}</span>
        </p>
      )}
    </form>
  );
}
