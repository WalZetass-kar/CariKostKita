import AdminPenggunaPage from '../pengguna/page';

export default function AdminPemilikPage() {
  return (
    <AdminPenggunaPage
      forcedRole="owner"
      pageTitle="Manajemen Pemilik Kost"
      pageDesc="Daftar mitra pemilik properti terverifikasi, status aktif akun, dan kontrol role."
    />
  );
}
