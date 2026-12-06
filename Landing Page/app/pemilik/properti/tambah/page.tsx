import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { OwnerPropertyForm } from '@/components/owner/OwnerPropertyForm';

export default function PemilikTambahPropertiPage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <Link
          href="/pemilik/properti"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C4E4B] hover:text-[#790F13] mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Kembali ke Properti Saya
        </Link>
        <h1 className="text-2xl font-extrabold text-[#261B19]">Tambah Properti Kost Baru</h1>
        <p className="mt-1 text-sm text-[#5C4E4B]">
          Setelah disimpan, properti otomatis masuk ke antrean verifikasi Admin sebelum ditayangkan ke publik.
        </p>
      </div>
      <OwnerPropertyForm />
    </div>
  );
}
