import type { Metadata } from 'next';
import { Mail, Phone, MapPin, MessageCircle } from 'lucide-react';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { ContactComposer } from '@/components/public/ContactComposer';
import { loadLandingSettings, readSetting } from '@/lib/landing-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Kontak Resmi | CariKostKita',
  description: 'Hubungi tim dukungan CariKostKita melalui WhatsApp resmi, email support, atau alamat operasional kami.',
  alternates: { canonical: '/kontak' },
};

export default async function KontakPage() {
  const settings = await loadLandingSettings();
  const wa = readSetting(settings, 'contactWhatsapp', 'contact_whatsapp', '6281200000000');
  const email = readSetting(settings, 'supportEmail', 'support_email', 'support@carikostkita.my.id');
  const phone = readSetting(settings, 'contactPhone', 'contact_phone', wa);
  const address = readSetting(settings, 'officeAddress', 'office_address', 'Pekanbaru, Riau, Indonesia');

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 space-y-10">
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
            Layanan Dukungan
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">Hubungi CariKostKita</h1>
          <p className="text-sm text-[#5C4E4B]">
            Butuh bantuan pencarian hunian, kendala akun, atau verifikasi kepemilikan properti? Hubungi kanal resmi kami di bawah ini.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageCircle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#6A5D5A]">WhatsApp Resmi</p>
                  <p className="text-sm font-extrabold text-[#261B19]">{wa}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                  <Mail className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#6A5D5A]">Email Dukungan</p>
                  <p className="text-sm font-extrabold text-[#261B19]">{email}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2EA] text-[#261B19]">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#6A5D5A]">Telepon</p>
                  <p className="text-sm font-extrabold text-[#261B19]">{phone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6F2EA] text-[#261B19]">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[#6A5D5A]">Alamat Operasional</p>
                  <p className="text-sm font-semibold text-[#5C4E4B]">{address}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ContactComposer whatsappNumber={wa} supportEmail={email} />
          </div>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
