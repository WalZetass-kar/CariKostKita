'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Upload, Star, Trash2, MapPin, Save } from 'lucide-react';
import type { KostItem } from '@/lib/types';
import type { WilayahOption } from '@/app/api/wilayah/route';
import { extractFacilityList } from '@/lib/slug';
import { bffFetch, uploadImageViaBff, ApiClientError } from '@/lib/bff-client';
import { useToast } from '@/components/providers/AppProviders';
import { LocationPickerMap } from '@/components/map/LocationPickerMap';
import { RegionCombobox } from '@/components/owner/RegionCombobox';
import { ConfirmModal } from '@/components/ui/Modal';

function stripRegionPrefix(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/^(provinsi|kabupaten|kab\.?|kota|kecamatan|kec\.?|kelurahan|kel\.?|desa)\s+/i, '')
    .trim();
}

function findMatchingOption(options: WilayahOption[], target: string): WilayahOption | undefined {
  const clean = target.trim().toLowerCase();
  if (!clean) return undefined;
  const exact = options.find((opt) => opt.name.toLowerCase() === clean);
  if (exact) return exact;
  const strippedTarget = stripRegionPrefix(clean);
  if (!strippedTarget) return undefined;
  return options.find((opt) => stripRegionPrefix(opt.name) === strippedTarget);
}

const PRESET_FACILITIES = [
  'Kamar Mandi Dalam',
  'AC',
  'WiFi Kencang',
  'Kasur Springbed',
  'Lemari Pakaian',
  'Meja Belajar',
  'Parkir Motor',
  'Parkir Mobil',
  'CCTV 24 Jam',
  'Dapur Bersama',
  'Listrik Termasuk',
];

export function OwnerPropertyForm({ initialKost }: { initialKost?: KostItem | null }) {
  const router = useRouter();
  const { toast } = useToast();
  const isEdit = Boolean(initialKost?.id);

  const [name, setName] = useState(initialKost?.name || '');
  const [genderType, setGenderType] = useState<'PUTRA' | 'PUTRI' | 'CAMPUR'>(
    (initialKost?.gender_type as 'PUTRA' | 'PUTRI' | 'CAMPUR') || 'CAMPUR'
  );
  const [address, setAddress] = useState(initialKost?.address || '');
  const [province, setProvince] = useState(initialKost?.province || 'Riau');
  const [city, setCity] = useState(initialKost?.city || 'Kota Pekanbaru');
  const [district, setDistrict] = useState(initialKost?.district || '');
  const [village, setVillage] = useState(initialKost?.village || '');
  const [noWhatsapp, setNoWhatsapp] = useState(initialKost?.no_whatsapp || '');
  const [priceMin, setPriceMin] = useState(String(initialKost?.price_min || ''));
  const [priceMax, setPriceMax] = useState(String(initialKost?.price_max || ''));
  const [totalKamar, setTotalKamar] = useState(String(initialKost?.total_kamar || 1));
  const [kamarTersedia, setKamarTersedia] = useState(
    String(initialKost?.kamar_tersedia ?? initialKost?.total_kamar ?? 1)
  );
  const [description, setDescription] = useState(initialKost?.description || '');
  const [facilities, setFacilities] = useState<string[]>(() =>
    extractFacilityList(initialKost?.facilities)
  );
  const [customFacility, setCustomFacility] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>(
    Array.isArray(initialKost?.image_urls) ? initialKost.image_urls : []
  );
  const [thumbnailUrl, setThumbnailUrl] = useState<string>(initialKost?.thumbnail_url || '');
  const [latitude, setLatitude] = useState<number | null>(
    typeof initialKost?.latitude === 'number' ? initialKost.latitude : null
  );
  const [longitude, setLongitude] = useState<number | null>(
    typeof initialKost?.longitude === 'number' ? initialKost.longitude : null
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletePhotoUrl, setDeletePhotoUrl] = useState<string | null>(null);
  const [pendingSubmitVerification, setPendingSubmitVerification] = useState<boolean | null>(null);

  const [provinceOptions, setProvinceOptions] = useState<WilayahOption[]>([]);
  const [regencyOptions, setRegencyOptions] = useState<WilayahOption[]>([]);
  const [districtOptions, setDistrictOptions] = useState<WilayahOption[]>([]);
  const [villageOptions, setVillageOptions] = useState<WilayahOption[]>([]);

  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedRegencyId, setSelectedRegencyId] = useState('');
  const [selectedDistrictId, setSelectedDistrictId] = useState('');

  const [loadingProvinces, setLoadingProvinces] = useState(true);
  const [loadingRegencies, setLoadingRegencies] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingVillages, setLoadingVillages] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProvinces() {
      setLoadingProvinces(true);
      try {
        const res = await fetch('/api/wilayah?level=provinces');
        const json = (await res.json()) as { data?: WilayahOption[] };
        if (!active) return;
        const list = Array.isArray(json.data) ? json.data : [];
        setProvinceOptions(list);
        const matched = findMatchingOption(list, province);
        if (matched) setSelectedProvinceId(matched.id);
      } catch {
        if (active) setProvinceOptions([]);
      } finally {
        if (active) setLoadingProvinces(false);
      }
    }
    void loadProvinces();
    return () => {
      active = false;
    };
    // Initial mount resolution only; user changes update selectedProvinceId directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedProvinceId) {
      setRegencyOptions([]);
      return;
    }
    let active = true;
    async function loadRegencies() {
      setLoadingRegencies(true);
      try {
        const res = await fetch(`/api/wilayah?level=regencies&parentId=${encodeURIComponent(selectedProvinceId)}`);
        const json = (await res.json()) as { data?: WilayahOption[] };
        if (!active) return;
        const list = Array.isArray(json.data) ? json.data : [];
        setRegencyOptions(list);
        const matched = findMatchingOption(list, city);
        if (matched) setSelectedRegencyId(matched.id);
      } catch {
        if (active) setRegencyOptions([]);
      } finally {
        if (active) setLoadingRegencies(false);
      }
    }
    void loadRegencies();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProvinceId]);

  useEffect(() => {
    if (!selectedRegencyId) {
      setDistrictOptions([]);
      return;
    }
    let active = true;
    async function loadDistricts() {
      setLoadingDistricts(true);
      try {
        const res = await fetch(`/api/wilayah?level=districts&parentId=${encodeURIComponent(selectedRegencyId)}`);
        const json = (await res.json()) as { data?: WilayahOption[] };
        if (!active) return;
        const list = Array.isArray(json.data) ? json.data : [];
        setDistrictOptions(list);
        const matched = findMatchingOption(list, district);
        if (matched) setSelectedDistrictId(matched.id);
      } catch {
        if (active) setDistrictOptions([]);
      } finally {
        if (active) setLoadingDistricts(false);
      }
    }
    void loadDistricts();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRegencyId]);

  useEffect(() => {
    if (!selectedDistrictId) {
      setVillageOptions([]);
      return;
    }
    let active = true;
    async function loadVillages() {
      setLoadingVillages(true);
      try {
        const res = await fetch(`/api/wilayah?level=villages&parentId=${encodeURIComponent(selectedDistrictId)}`);
        const json = (await res.json()) as { data?: WilayahOption[] };
        if (!active) return;
        setVillageOptions(Array.isArray(json.data) ? json.data : []);
      } catch {
        if (active) setVillageOptions([]);
      } finally {
        if (active) setLoadingVillages(false);
      }
    }
    void loadVillages();
    return () => {
      active = false;
    };
  }, [selectedDistrictId]);

  const toggleFacility = (fac: string) => {
    setFacilities((prev) =>
      prev.includes(fac) ? prev.filter((item) => item !== fac) : [...prev, fac]
    );
  };

  const addCustomFacility = () => {
    const val = customFacility.trim();
    if (!val) return;
    if (!facilities.includes(val)) {
      setFacilities((prev) => [...prev, val]);
    }
    setCustomFacility('');
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const res = await uploadImageViaBff(file);
        if (res.url) uploadedUrls.push(res.url);
      }
      if (uploadedUrls.length > 0) {
        setImageUrls((prev) => {
          const next = [...prev, ...uploadedUrls];
          if (!thumbnailUrl) setThumbnailUrl(next[0]);
          return next;
        });
        toast({ title: `${uploadedUrls.length} foto berhasil diunggah`, kind: 'success' });
      }
    } catch (err) {
      toast({ title: err instanceof ApiClientError ? err.message : 'Gagal unggah foto', kind: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const requestSubmit = (e: React.FormEvent, submitForVerification = true) => {
    e.preventDefault();
    if (!province.trim() || !city.trim()) {
      toast({
        title: 'Pilih Provinsi dan Kota/Kabupaten terlebih dahulu',
        kind: 'error',
      });
      return;
    }
    if (isEdit && !submitForVerification) {
      void executeSubmit(false);
      return;
    }
    setPendingSubmitVerification(submitForVerification);
  };

  const executeSubmit = async (overrideVerify?: boolean) => {
    const submitForVerification = overrideVerify ?? pendingSubmitVerification;
    if (submitForVerification === null) return;
    setSaving(true);
    const pMin = Number(priceMin) || 0;
    const pMax = Number(priceMax) >= pMin ? Number(priceMax) : pMin;
    const payload = {
      name: name.trim(),
      gender_type: genderType,
      address: address.trim(),
      province: province.trim(),
      city: city.trim(),
      district: district.trim() || null,
      village: village.trim() || null,
      no_whatsapp: noWhatsapp.trim() || null,
      price_min: pMin,
      price_max: pMax,
      total_kamar: Math.max(1, Number(totalKamar) || 1),
      kamar_tersedia: Math.max(0, Number(kamarTersedia) || 0),
      description: description.trim(),
      facilities,
      image_urls: imageUrls,
      thumbnail_url: thumbnailUrl || imageUrls[0] || null,
      latitude,
      longitude,
      ...(isEdit ? { submit_for_verification: submitForVerification } : { save_as_draft: false }),
    };

    try {
      if (isEdit && initialKost) {
        await bffFetch(`/api/bff/api/v1/me/owner-kosts/${initialKost.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast({ title: 'Perubahan properti disimpan', kind: 'success' });
      } else {
        await bffFetch('/api/bff/api/v1/me/owner-kosts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast({
          title: 'Properti Berhasil Dikirim!',
          description: 'Properti otomatis masuk ke antrean verifikasi Admin sebelum tayang publik.',
          kind: 'success',
        });
      }
      setPendingSubmitVerification(null);
      router.push('/pemilik/properti');
      router.refresh();
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal menyimpan properti',
        kind: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <form onSubmit={(e) => requestSubmit(e, true)} className="space-y-6">
      <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#261B19]">Informasi Dasar Properti</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Nama Kost *</label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Kost Anggrek Residence Panam"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tipe Hunian *</label>
            <select
              value={genderType}
              onChange={(e) => setGenderType(e.target.value as 'PUTRA' | 'PUTRI' | 'CAMPUR')}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm font-semibold"
            >
              <option value="PUTRA">Khusus Putra</option>
              <option value="PUTRI">Khusus Putri</option>
              <option value="CAMPUR">Campur</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Harga Min / Bulan (Rp) *</label>
            <input
              type="number"
              required
              min={0}
              value={priceMin}
              onChange={(e) => setPriceMin(e.target.value)}
              placeholder="850000"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Harga Max / Bulan (Rp)</label>
            <input
              type="number"
              min={0}
              value={priceMax}
              onChange={(e) => setPriceMax(e.target.value)}
              placeholder="1500000"
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Total Kamar *</label>
            <input
              type="number"
              required
              min={1}
              value={totalKamar}
              onChange={(e) => setTotalKamar(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Kamar Tersedia *</label>
            <input
              type="number"
              required
              min={0}
              value={kamarTersedia}
              onChange={(e) => setKamarTersedia(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Nomor WhatsApp Kontak</label>
          <input
            type="tel"
            value={noWhatsapp}
            onChange={(e) => setNoWhatsapp(e.target.value)}
            placeholder="0812xxxxxxxx"
            className="w-full sm:w-80 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Deskripsi &amp; Peraturan Kost</label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan akses jalan, jarak ke kampus, kebijakan listrik/air, jam bertamu, dan aturan penting lainnya..."
            className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3.5 text-sm"
          />
        </div>
      </section>

      <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#261B19]">Alamat &amp; Koordinat Peta</h2>
        <div>
          <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Alamat Lengkap *</label>
          <input
            type="text"
            required
            minLength={5}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Jl. HR Soebrantas No. ..., Kel. ..., Kec. ..."
            className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <RegionCombobox
            id="kost-province"
            label="Provinsi"
            required
            value={province}
            options={provinceOptions}
            loading={loadingProvinces}
            placeholder="Pilih provinsi"
            searchPlaceholder="Cari provinsi di Indonesia..."
            onSelect={(opt, custom) => {
              const nextVal = opt?.name ?? custom ?? '';
              setProvince(nextVal);
              setSelectedProvinceId(opt?.id || '');
              setCity('');
              setSelectedRegencyId('');
              setDistrict('');
              setSelectedDistrictId('');
              setVillage('');
              setRegencyOptions([]);
              setDistrictOptions([]);
              setVillageOptions([]);
            }}
          />

          <RegionCombobox
            id="kost-city"
            label="Kota / Kabupaten"
            required
            value={city}
            options={regencyOptions}
            loading={loadingRegencies}
            disabled={!province}
            placeholder={province ? 'Pilih kota / kabupaten' : 'Pilih provinsi dulu'}
            searchPlaceholder="Cari kota atau kabupaten..."
            onSelect={(opt, custom) => {
              const nextVal = opt?.name ?? custom ?? '';
              setCity(nextVal);
              setSelectedRegencyId(opt?.id || '');
              setDistrict('');
              setSelectedDistrictId('');
              setVillage('');
              setDistrictOptions([]);
              setVillageOptions([]);
            }}
          />

          <RegionCombobox
            id="kost-district"
            label="Kecamatan"
            value={district}
            options={districtOptions}
            loading={loadingDistricts}
            disabled={!city}
            placeholder={city ? 'Pilih kecamatan' : 'Pilih kota/kabupaten dulu'}
            searchPlaceholder="Cari nama kecamatan..."
            onSelect={(opt, custom) => {
              const nextVal = opt?.name ?? custom ?? '';
              setDistrict(nextVal);
              setSelectedDistrictId(opt?.id || '');
              setVillage('');
              setVillageOptions([]);
            }}
          />

          <RegionCombobox
            id="kost-village"
            label="Kelurahan / Desa"
            value={village}
            options={villageOptions}
            loading={loadingVillages}
            disabled={!district}
            placeholder={district ? 'Pilih kelurahan / desa' : 'Pilih kecamatan dulu'}
            searchPlaceholder="Cari nama kelurahan atau desa..."
            helperText="Jika wilayah baru belum terdaftar, ketik lalu pilih input manual."
            onSelect={(opt, custom) => {
              setVillage(opt?.name ?? custom ?? '');
            }}
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4E4B]">
              <MapPin className="h-3.5 w-3.5 text-[#790F13]" />
              Titik Peta: {latitude !== null && longitude !== null ? `${latitude}, ${longitude}` : 'Belum dipilih'}
            </span>
          </div>
          <LocationPickerMap
            latitude={latitude}
            longitude={longitude}
            onChange={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
          />
        </div>
      </section>

      <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#261B19]">Fasilitas &amp; Galeri Foto</h2>
        <div className="flex flex-wrap gap-2">
          {PRESET_FACILITIES.map((fac) => {
            const active = facilities.includes(fac);
            return (
              <button
                key={fac}
                type="button"
                onClick={() => toggleFacility(fac)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-[#790F13] bg-[#790F13] text-white'
                    : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B]'
                }`}
              >
                {fac}
              </button>
            );
          })}
        </div>

        <div className="flex gap-2 max-w-md">
          <input
            type="text"
            value={customFacility}
            onChange={(e) => setCustomFacility(e.target.value)}
            placeholder="Tambah fasilitas lain..."
            className="flex-1 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={addCustomFacility}
            className="rounded-xl border border-[#D8CEBF] bg-white px-4 py-2 text-xs font-bold hover:bg-[#F6F2EA]"
          >
            Tambah
          </button>
        </div>

        <div className="border-t border-[#E8E0D5] pt-4 space-y-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-2.5 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition">
            <Upload className="h-4 w-4" />
            {uploading ? 'Mengunggah Foto...' : 'Unggah Foto Kost (JPG/PNG/WebP)'}
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              disabled={uploading}
              className="hidden"
            />
          </label>

          {imageUrls.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {imageUrls.map((url) => {
                const isPrimary = thumbnailUrl === url;
                return (
                  <div key={url} className="overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#FCFAF5]">
                    <img src={url} alt="Foto kost" className="h-28 w-full object-cover" />
                    <div className="flex items-center justify-between p-2">
                      <button
                        type="button"
                        onClick={() => setThumbnailUrl(url)}
                        className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                          isPrimary ? 'text-[#790F13]' : 'text-[#6A5D5A]'
                        }`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isPrimary ? 'fill-current' : ''}`} />
                        {isPrimary ? 'Utama' : 'Jadikan Utama'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePhotoUrl(url)}
                        aria-label="Hapus foto"
                        className="text-red-700 p-1 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-end gap-3">
        {isEdit && (
          <button
            type="button"
            disabled={saving}
            onClick={(e) => requestSubmit(e, false)}
            className="rounded-xl border border-[#D8CEBF] bg-white px-5 py-3 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] disabled:opacity-50"
          >
            Simpan Perubahan Saja
          </button>
        )}
        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex items-center gap-2 rounded-xl bg-[#790F13] px-6 py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {saving
            ? 'Menyimpan...'
            : isEdit
              ? 'Simpan & Ajukan Review Admin'
              : 'Kirim Properti ke Verifikasi Admin'}
        </button>
      </div>
    </form>

    <ConfirmModal
      open={Boolean(deletePhotoUrl)}
      onClose={() => setDeletePhotoUrl(null)}
      onConfirm={() => {
        if (!deletePhotoUrl) return;
        const next = imageUrls.filter((u) => u !== deletePhotoUrl);
        setImageUrls(next);
        if (thumbnailUrl === deletePhotoUrl) setThumbnailUrl(next[0] || '');
        setDeletePhotoUrl(null);
      }}
      title="Hapus Foto Kost?"
      message="Foto ini akan dihapus dari galeri properti Anda. Anda masih bisa mengunggah foto lain sebelum menyimpan."
      confirmLabel="Ya, Hapus Foto"
      destructive
    />

    <ConfirmModal
      open={pendingSubmitVerification !== null}
      onClose={() => !saving && setPendingSubmitVerification(null)}
      onConfirm={() => void executeSubmit()}
      title={isEdit ? 'Simpan Perubahan Properti?' : 'Kirim Data Properti Kost?'}
      message={
        isEdit && pendingSubmitVerification === false
          ? `Perubahan data properti "${name.trim() || 'Kost'}" akan langsung disimpan tanpa mengirim ulang review Admin.`
          : `Data properti "${name.trim() || 'Kost'}" akan disimpan dan dikirim ke antrean verifikasi Admin.`
      }
      confirmLabel={isEdit ? 'Ya, Simpan' : 'Ya, Kirim Sekarang'}
      loading={saving}
    />
    </>
  );
}
