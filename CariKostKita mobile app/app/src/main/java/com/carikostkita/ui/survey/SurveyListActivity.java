package com.carikostkita.ui.survey;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.carikostkita.R;
import com.carikostkita.data.model.SurveyRequest;
import com.carikostkita.data.model.SurveyKostOption;
import com.carikostkita.data.model.SurveySlot;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.repository.SurveyRepository;
import com.carikostkita.ui.detail.DetailKostActivity;
import com.carikostkita.util.AppDialogHelper;
import com.carikostkita.util.PageHeader;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanner;
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions;
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning;
import com.google.mlkit.vision.barcode.common.Barcode;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Jadwal survei: pencari melihat & membatalkan, pemilik mengonfirmasi / menolak / menandai selesai. */
public class SurveyListActivity extends AppCompatActivity {

    private SurveyRepository repo;
    private boolean asOwner;
    private final List<SurveyRequest> items = new ArrayList<>();
    private Adapter adapter;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_survey_list);
        SessionManager session = new SessionManager(this);
        if (!session.isLoggedIn()) {
            finish();
            return;
        }
        String mode = session.getActiveRoleMode();
        asOwner = (session.isPemilikKost() && !"PENCARI".equals(mode))
                || (session.isDeveloper() && "PEMILIK".equals(mode));
        repo = new SurveyRepository(this);
        PageHeader.bind(findViewById(android.R.id.content), "Jadwal Survei",
                asOwner ? "Konfirmasi kunjungan calon penyewa" : "Kunjungan kost yang kamu ajukan");
        findViewById(R.id.btn_survey_back).setOnClickListener(v -> finish());
        MaterialButton scanQrBtn = findViewById(R.id.btn_survey_scan_qr);
        if (scanQrBtn != null) {
            scanQrBtn.setVisibility(asOwner ? View.VISIBLE : View.GONE);
            scanQrBtn.setOnClickListener(v -> scanCheckIn());
        }
        MaterialButton manageSlots = findViewById(R.id.btn_survey_manage_slots);
        manageSlots.setVisibility(asOwner ? View.VISIBLE : View.GONE);
        manageSlots.setOnClickListener(v -> manageSurveySlots());
        RecyclerView rv = findViewById(R.id.rv_surveys);
        rv.setLayoutManager(new LinearLayoutManager(this));
        adapter = new Adapter();
        rv.setAdapter(adapter);
    }

    @Override
    protected void onResume() {
        super.onResume();
        load();
    }

    private void load() {
        findViewById(R.id.pb_surveys).setVisibility(View.VISIBLE);
        repo.list(!asOwner, new DataCallback<List<SurveyRequest>>() {
            @Override
            public void onSuccess(List<SurveyRequest> data) {
                findViewById(R.id.pb_surveys).setVisibility(View.GONE);
                items.clear();
                items.addAll(data);
                adapter.notifyDataSetChanged();
                TextView empty = findViewById(R.id.tv_surveys_empty);
                empty.setVisibility(items.isEmpty() ? View.VISIBLE : View.GONE);
                empty.setText(asOwner ? "Belum ada permintaan survei. Permintaan baru akan muncul di sini dan sebagai notifikasi."
                        : "Belum ada jadwal survei. Buka halaman kost lalu ketuk \"Jadwalkan Survei\".");
            }

            @Override
            public void onError(String message) {
                findViewById(R.id.pb_surveys).setVisibility(View.GONE);
                TextView empty = findViewById(R.id.tv_surveys_empty);
                empty.setVisibility(View.VISIBLE);
                empty.setText(message);
            }
        });
    }

    private void change(SurveyRequest s, String status, String alasan) {
        repo.updateStatus(s.id, status, alasan, new DataCallback<Boolean>() {
            @Override
            public void onSuccess(Boolean ok) {
                load();
            }

            @Override
            public void onError(String message) {
                Toast.makeText(SurveyListActivity.this, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void manageSurveySlots() {
        repo.listOwnerKosts(new DataCallback<List<SurveyKostOption>>() {
            @Override public void onSuccess(List<SurveyKostOption> kosts) {
                if (kosts == null || kosts.isEmpty()) {
                    Toast.makeText(SurveyListActivity.this, "Tambahkan kost milik Anda terlebih dahulu", Toast.LENGTH_SHORT).show();
                    return;
                }
                String[] labels = new String[kosts.size()];
                for (int i = 0; i < kosts.size(); i++) labels[i] = kosts.get(i).name;
                new MaterialAlertDialogBuilder(SurveyListActivity.this)
                        .setTitle("Kelola slot survei")
                        .setItems(labels, (dialog, which) -> showSlotsForKost(kosts.get(which)))
                        .show();
            }
            @Override public void onError(String message) { AppDialogHelper.showError(SurveyListActivity.this, "Slot Survei", message); }
        });
    }

    private void showSlotsForKost(SurveyKostOption kost) {
        repo.listSlots(kost.id, true, new DataCallback<List<SurveySlot>>() {
            @Override public void onSuccess(List<SurveySlot> slots) {
                String[] labels = new String[slots == null ? 0 : slots.size()];
                for (int i = 0; i < labels.length; i++) {
                    SurveySlot slot = slots.get(i);
                    labels[i] = when(slot.startsAt) + " (" + (slot.isActive ? "Aktif" : "Nonaktif") + ")";
                }
                MaterialAlertDialogBuilder builder = new MaterialAlertDialogBuilder(SurveyListActivity.this)
                        .setTitle(kost.name)
                        .setNegativeButton("Tutup", null)
                        .setPositiveButton("Tambah slot", (dialog, which) -> createSlotForKost(kost));
                if (labels.length == 0) {
                    builder.setMessage("Belum ada slot. Tambahkan jadwal ketersediaan baru.");
                } else {
                    builder.setItems(labels, (dialog, which) -> toggleSlot(kost, slots.get(which)));
                }
                builder.show();
            }
            @Override public void onError(String message) { AppDialogHelper.showError(SurveyListActivity.this, "Slot Survei", message); }
        });
    }

    private void toggleSlot(SurveyKostOption kost, SurveySlot slot) {
        repo.updateSlot(slot.id, !slot.isActive, new DataCallback<Boolean>() {
            @Override public void onSuccess(Boolean ignored) {
                Toast.makeText(SurveyListActivity.this, "Status slot diperbarui", Toast.LENGTH_SHORT).show();
                showSlotsForKost(kost);
            }
            @Override public void onError(String message) { AppDialogHelper.showError(SurveyListActivity.this, "Slot Survei", message); }
        });
    }

    private void createSlotForKost(SurveyKostOption kost) {
        long tomorrow = System.currentTimeMillis() + 86400000L;
        com.google.android.material.datepicker.MaterialDatePicker<Long> picker = com.google.android.material.datepicker.MaterialDatePicker.Builder.datePicker()
                .setTitleText("Pilih tanggal slot survei").setSelection(tomorrow).build();
        picker.addOnPositiveButtonClickListener(dateUtc -> pickSlotStartTime(kost, dateUtc));
        picker.show(getSupportFragmentManager(), "survey_slot_date");
    }

    private void pickSlotStartTime(SurveyKostOption kost, long dateUtc) {
        com.google.android.material.timepicker.MaterialTimePicker picker = new com.google.android.material.timepicker.MaterialTimePicker.Builder()
                .setTimeFormat(com.google.android.material.timepicker.TimeFormat.CLOCK_24H).setHour(10).setMinute(0).setTitleText("Jam mulai slot").build();
        picker.addOnPositiveButtonClickListener(v -> pickSlotEndTime(kost, dateUtc, picker.getHour(), picker.getMinute()));
        picker.show(getSupportFragmentManager(), "survey_slot_start");
    }

    private void pickSlotEndTime(SurveyKostOption kost, long dateUtc, int startHour, int startMinute) {
        com.google.android.material.timepicker.MaterialTimePicker picker = new com.google.android.material.timepicker.MaterialTimePicker.Builder()
                .setTimeFormat(com.google.android.material.timepicker.TimeFormat.CLOCK_24H).setHour(Math.min(startHour + 1, 23)).setMinute(startMinute).setTitleText("Jam selesai slot").build();
        picker.addOnPositiveButtonClickListener(v -> {
            java.util.Calendar day = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC")); day.setTimeInMillis(dateUtc);
            java.util.Calendar start = java.util.Calendar.getInstance(); start.set(day.get(java.util.Calendar.YEAR), day.get(java.util.Calendar.MONTH), day.get(java.util.Calendar.DAY_OF_MONTH), startHour, startMinute, 0);
            java.util.Calendar end = java.util.Calendar.getInstance(); end.set(day.get(java.util.Calendar.YEAR), day.get(java.util.Calendar.MONTH), day.get(java.util.Calendar.DAY_OF_MONTH), picker.getHour(), picker.getMinute(), 0);
            if (start.getTimeInMillis() <= System.currentTimeMillis() || end.getTimeInMillis() <= start.getTimeInMillis()) {
                Toast.makeText(this, "Pilih rentang waktu slot yang valid", Toast.LENGTH_SHORT).show(); return;
            }
            String startsAt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).format(start.getTime());
            String endsAt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).format(end.getTime());
            repo.createSlot(kost.id, startsAt, endsAt, new DataCallback<Boolean>() {
                @Override public void onSuccess(Boolean ignored) {
                    Toast.makeText(SurveyListActivity.this, "Slot survei ditambahkan", Toast.LENGTH_SHORT).show();
                    showSlotsForKost(kost);
                }
                @Override public void onError(String message) { AppDialogHelper.showError(SurveyListActivity.this, "Slot Survei", message); }
            });
        });
        picker.show(getSupportFragmentManager(), "survey_slot_end");
    }

    static String when(String iso) {
        if (iso == null || iso.length() < 19) return "";
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            in.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            Date d = in.parse(iso.substring(0, 19));
            return d == null ? "" : new SimpleDateFormat("EEEE, d MMM yyyy • HH:mm", new Locale("in", "ID")).format(d);
        } catch (Exception e) {
            return iso;
        }
    }

    private class Adapter extends RecyclerView.Adapter<Adapter.VH> {
        class VH extends RecyclerView.ViewHolder {
            final TextView kost, status, whenTv, meta;
            final ImageView qr;
            final LinearLayout actions;

            VH(View v) {
                super(v);
                kost = v.findViewById(R.id.tv_survey_kost);
                status = v.findViewById(R.id.tv_survey_status);
                whenTv = v.findViewById(R.id.tv_survey_when);
                meta = v.findViewById(R.id.tv_survey_meta);
                qr = v.findViewById(R.id.iv_survey_qr);
                actions = v.findViewById(R.id.layout_survey_actions);
            }
        }

        @NonNull
        @Override
        public VH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            return new VH(LayoutInflater.from(parent.getContext()).inflate(R.layout.item_survey, parent, false));
        }

        @Override
        public void onBindViewHolder(@NonNull VH h, int position) {
            SurveyRequest s = items.get(position);
            h.kost.setText(s.namaKost != null ? s.namaKost : "Kost");
            h.status.setText(s.getStatusLabel());
            boolean good = SurveyRequest.DIKONFIRMASI.equals(s.status) || SurveyRequest.SELESAI.equals(s.status);
            boolean bad = SurveyRequest.DITOLAK.equals(s.status) || SurveyRequest.DIBATALKAN.equals(s.status);
            h.status.setBackgroundResource(bad ? R.drawable.bg_pill_penuh : R.drawable.bg_pill_tersedia);
            h.status.setTextColor(ContextCompat.getColor(SurveyListActivity.this,
                    bad ? R.color.status_penuh : good ? R.color.status_tersedia : R.color.primary));
            h.whenTv.setText(when(s.jadwal));
            StringBuilder meta = new StringBuilder();
            if (asOwner) meta.append("Pengaju: ").append(s.namaPencari != null ? s.namaPencari : "Calon penyewa");
            if (s.catatan != null && !s.catatan.isEmpty()) meta.append(meta.length() > 0 ? "\n" : "").append("Catatan: ").append(s.catatan);
            if (s.alasan != null && !s.alasan.isEmpty()) meta.append(meta.length() > 0 ? "\n" : "").append("Alasan: ").append(s.alasan);
            h.meta.setText(meta.toString());
            h.meta.setVisibility(meta.length() == 0 ? View.GONE : View.VISIBLE);
            if (!asOwner && SurveyRequest.DIKONFIRMASI.equals(s.status) && s.qrToken != null && !s.qrToken.isEmpty()) {
                h.qr.setImageBitmap(createQrBitmap(s.qrToken));
                h.qr.setVisibility(View.VISIBLE);
            } else {
                h.qr.setImageDrawable(null);
                h.qr.setVisibility(View.GONE);
            }

            h.actions.removeAllViews();
            if (asOwner && SurveyRequest.MENUNGGU.equals(s.status)) {
                addAction(h.actions, "Tolak", false, v -> askReason(s, SurveyRequest.DITOLAK));
                addAction(h.actions, "Konfirmasi", true, v -> AppDialogHelper.showConfirm(
                        SurveyListActivity.this,
                        "Konfirmasi Jadwal Survei?",
                        "Calon penyewa akan menerima notifikasi bahwa jadwal survei telah Anda setujui.",
                        "Ya, Konfirmasi",
                        () -> change(s, SurveyRequest.DIKONFIRMASI, null)));
            } else if (asOwner && SurveyRequest.DIKONFIRMASI.equals(s.status)) {
                addAction(h.actions, "Batalkan", false, v -> askReason(s, SurveyRequest.DITOLAK));
                addAction(h.actions, "Kalender", false, v -> addToCalendar(s));
                if (s.qrToken != null && !s.qrToken.isEmpty()) {
                    addAction(h.actions, "Scan QR", false, v -> scanCheckIn());
                }
                addAction(h.actions, "Tandai selesai", true, v -> AppDialogHelper.showConfirm(
                        SurveyListActivity.this,
                        "Tandai Survei Selesai?",
                        "Jadwal survei ini akan ditandai selesai dan calon penyewa dapat memberi ulasan.",
                        "Ya, Selesai",
                        () -> change(s, SurveyRequest.SELESAI, null)));
            } else if (!asOwner && s.isActive()) {
                addAction(h.actions, "Batalkan", false, v -> AppDialogHelper.showConfirm(SurveyListActivity.this,
                        "Batalkan survei?", "Pemilik akan melihat bahwa kamu membatalkan jadwal ini.", "Batalkan",
                        () -> change(s, SurveyRequest.DIBATALKAN, null)));
                if (SurveyRequest.DIKONFIRMASI.equals(s.status)) {
                    addAction(h.actions, "Kalender", false, v -> addToCalendar(s));
                }
                addAction(h.actions, "Lihat kost", true, v -> openKost(s));
            } else if (!asOwner && SurveyRequest.SELESAI.equals(s.status)) {
                addAction(h.actions, "Tulis ulasan", true, v -> openKost(s));
            }
            h.actions.setVisibility(h.actions.getChildCount() == 0 ? View.GONE : View.VISIBLE);
        }

        @Override
        public int getItemCount() {
            return items.size();
        }
    }

    private Bitmap createQrBitmap(String token) {
        try {
            BitMatrix matrix = new MultiFormatWriter().encode(token, BarcodeFormat.QR_CODE, 160, 160);
            Bitmap bitmap = Bitmap.createBitmap(160, 160, Bitmap.Config.RGB_565);
            for (int x = 0; x < 160; x++) for (int y = 0; y < 160; y++) {
                bitmap.setPixel(x, y, matrix.get(x, y) ? Color.BLACK : Color.WHITE);
            }
            return bitmap;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void submitCheckInToken(String token) {
        if (token == null || token.trim().isEmpty()) {
            Toast.makeText(this, "Token QR survei tidak boleh kosong.", Toast.LENGTH_SHORT).show();
            return;
        }
        repo.checkIn(token.trim(), new DataCallback<Boolean>() {
            @Override public void onSuccess(Boolean ok) {
                Toast.makeText(SurveyListActivity.this, "Check-in survei berhasil diverifikasi.", Toast.LENGTH_SHORT).show();
                load();
            }
            @Override public void onError(String message) {
                AppDialogHelper.showError(SurveyListActivity.this, "Check-In Gagal", message);
            }
        });
    }

    private void showManualCheckInDialog() {
        AppDialogHelper.showInput(
                this,
                "Check-In Token QR Survei",
                "Kamera QR tidak tersedia di perangkat ini. Masukkan kode tiket QR calon penyewa secara manual.",
                "Contoh: SRV-XXXX-XXXX",
                "",
                "Verifikasi",
                this::submitCheckInToken);
    }

    private void scanCheckIn() {
        try {
            GmsBarcodeScannerOptions options = new GmsBarcodeScannerOptions.Builder()
                    .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
                    .enableAutoZoom()
                    .build();
            GmsBarcodeScanner scanner = GmsBarcodeScanning.getClient(this, options);
            scanner.startScan()
                    .addOnSuccessListener(barcode -> {
                        String token = barcode.getRawValue();
                        if (token == null || token.trim().isEmpty()) {
                            Toast.makeText(this, "QR tidak memuat tiket survei", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        submitCheckInToken(token);
                    })
                    .addOnCanceledListener(() -> { })
                    .addOnFailureListener(error -> showManualCheckInDialog());
        } catch (Exception ignored) {
            showManualCheckInDialog();
        }
    }

    private void askReason(SurveyRequest s, String status) {
        AppDialogHelper.showInput(this, "Alasan untuk calon penyewa",
                "Beri tahu alasannya atau tawarkan waktu lain.", "Contoh: hari itu saya di luar kota, bisa Sabtu?",
                "", "Kirim", text -> change(s, status, text.isEmpty() ? null : text));
    }

    private void openKost(SurveyRequest s) {
        Intent i = new Intent(this, DetailKostActivity.class);
        i.putExtra("kost_id", s.kostId);
        startActivity(i);
    }

    private void addToCalendar(SurveyRequest s) {
        if (s == null || s.jadwal == null || s.jadwal.length() < 19) {
            Toast.makeText(this, "Jadwal survei belum ditentukan", Toast.LENGTH_SHORT).show();
            return;
        }
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            in.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
            Date d = in.parse(s.jadwal.substring(0, 19));
            long startTime = d != null ? d.getTime() : System.currentTimeMillis();
            long endTime = startTime + (60 * 60 * 1000); // 1 jam

            Intent intent = new Intent(Intent.ACTION_INSERT)
                    .setData(CalendarContract.Events.CONTENT_URI)
                    .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, startTime)
                    .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endTime)
                    .putExtra(CalendarContract.Events.TITLE, "Survei Kost: " + (s.namaKost != null ? s.namaKost : "CariKostKita"))
                    .putExtra(CalendarContract.Events.DESCRIPTION, "Jadwal survei kost melalui CariKostKita." +
                            (s.namaPencari != null ? "\nPencari: " + s.namaPencari : "") +
                            (s.catatan != null && !s.catatan.isEmpty() ? "\nCatatan: " + s.catatan : ""))
                    .putExtra(CalendarContract.Events.AVAILABILITY, CalendarContract.Events.AVAILABILITY_BUSY);

            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, "Gagal membuka aplikasi kalender", Toast.LENGTH_SHORT).show();
        }
    }

    private void addAction(LinearLayout parent, String label, boolean primary, View.OnClickListener click) {
        MaterialButton b = new MaterialButton(this, null, primary
                ? com.google.android.material.R.attr.materialButtonStyle
                : com.google.android.material.R.attr.materialButtonOutlinedStyle);
        b.setText(label);
        b.setAllCaps(false);
        if (primary) {
            b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(ContextCompat.getColor(this, R.color.primary)));
            b.setTextColor(ContextCompat.getColor(this, R.color.on_primary));
        } else {
            b.setTextColor(ContextCompat.getColor(this, R.color.primary));
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        if (parent.getChildCount() > 0) lp.setMarginStart((int) (8 * getResources().getDisplayMetrics().density));
        b.setOnClickListener(click);
        parent.addView(b, lp);
    }
}
