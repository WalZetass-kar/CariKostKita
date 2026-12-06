package com.carikostkita.ui.booking;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.remote.FastApiBookingService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.repository.VerificationRepository;
import com.carikostkita.util.AppDialogHelper;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class BookingListActivity extends AppCompatActivity {

    public static final String EXTRA_SCOPE = "EXTRA_SCOPE";

    private FastApiBookingService bookingService;
    private SessionManager sessionManager;
    private SwipeRefreshLayout swipeRefresh;
    private LinearLayout containerItems;
    private View layoutEmpty;
    private TextView tvEmptyTitle;
    private TextView tvEmptyDesc;
    private ProgressBar pbLoading;

    private String scope = "seeker";
    private long pendingProofInvoiceId = -1;

    private final ActivityResultLauncher<String> proofPicker =
            registerForActivityResult(new ActivityResultContracts.GetContent(), this::onProofImagePicked);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_booking_list);

        sessionManager = new SessionManager(this);
        if (!AuthPrompt.require(this, "melihat booking dan tagihan kost")) {
            finish();
            return;
        }

        String extraScope = getIntent().getStringExtra(EXTRA_SCOPE);
        if (extraScope != null && !extraScope.isEmpty()) {
            scope = extraScope;
        } else {
            scope = "PEMILIK".equalsIgnoreCase(sessionManager.getActiveRoleMode()) ? "owner" : "seeker";
        }

        bookingService = SupabaseClient.getInstance().createBookingService();

        Toolbar toolbar = findViewById(R.id.toolbar_booking_list);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
            getSupportActionBar().setTitle("owner".equals(scope) ? "Booking & Verifikasi Bayar" : "Booking & Tagihan Saya");
        }
        toolbar.setNavigationOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_booking_list);
        containerItems = findViewById(R.id.container_booking_items);
        layoutEmpty = findViewById(R.id.layout_booking_empty);
        tvEmptyTitle = findViewById(R.id.tv_booking_empty_title);
        tvEmptyDesc = findViewById(R.id.tv_booking_empty_desc);
        pbLoading = findViewById(R.id.pb_booking_loading);

        swipeRefresh.setOnRefreshListener(this::loadBookings);
        loadBookings();
    }

    private void loadBookings() {
        pbLoading.setVisibility(View.VISIBLE);
        bookingService.listBookings(scope, null, 1, 50).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null) {
                    showEmpty("Gagal Memuat Data", "Tarik ke bawah untuk mencoba lagi (" + response.code() + ").");
                    return;
                }
                JsonArray arr = response.body().getAsJsonArray("data");
                if (arr == null || arr.size() == 0) {
                    showEmpty(
                            "Belum Ada Booking",
                            "owner".equals(scope)
                                    ? "Permintaan booking kamar dari calon penyewa akan muncul di sini."
                                    : "Ajukan booking dari halaman detail kost untuk memesan kamar.");
                    return;
                }
                layoutEmpty.setVisibility(View.GONE);
                containerItems.removeAllViews();
                for (JsonElement el : arr) {
                    if (el.isJsonObject()) {
                        containerItems.addView(buildBookingCard(el.getAsJsonObject()));
                    }
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                showEmpty("Koneksi Bermasalah", "Periksa internet lalu tarik ke bawah untuk mencoba lagi.");
            }
        });
    }

    private void showEmpty(String title, String desc) {
        containerItems.removeAllViews();
        layoutEmpty.setVisibility(View.VISIBLE);
        tvEmptyTitle.setText(title);
        tvEmptyDesc.setText(desc);
    }

    private View buildBookingCard(JsonObject b) {
        float d = getResources().getDisplayMetrics().density;
        int pad = (int) (14 * d);

        MaterialCardView card = new MaterialCardView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) (12 * d);
        card.setLayoutParams(lp);
        card.setRadius(14 * d);
        card.setCardElevation(0f);
        card.setStrokeWidth((int) d);
        card.setStrokeColor(ContextCompat.getColor(this, R.color.border));
        card.setCardBackgroundColor(ContextCompat.getColor(this, R.color.surface));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, pad);

        long bookingId = getLong(b, "id", 0);
        String kostName = getStr(b, "nama_kost", "Kost #" + getLong(b, "kost_id", 0));
        String roomName = getStr(b, "nama_kamar", null);
        String checkIn = getStr(b, "check_in_date", "-");
        int months = (int) getLong(b, "duration_months", 1);
        double totalAmount = getDouble(b, "total_amount", 0);
        String status = getStr(b, "status", "MENUNGGU_KONFIRMASI");
        String ownerNote = getStr(b, "owner_note", null);
        String seekerName = getStr(b, "nama_pencari", null);
        JsonObject invoice = b.has("invoice") && b.get("invoice").isJsonObject()
                ? b.getAsJsonObject("invoice") : null;

        TextView tvTitle = new TextView(this);
        tvTitle.setText(roomName != null ? kostName + " • " + roomName : kostName);
        tvTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvTitle.setTextSize(15f);
        tvTitle.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(tvTitle);

        TextView tvMeta = new TextView(this);
        StringBuilder meta = new StringBuilder();
        if ("owner".equals(scope) && seekerName != null) {
            meta.append("Pemesan: ").append(seekerName).append("\n");
        }
        meta.append("Masuk: ").append(checkIn).append(" • Durasi: ").append(months).append(" bulan\n");
        meta.append("Total Tagihan Awal: ").append(FormatUtil.formatRupiah(Math.round(totalAmount)));
        tvMeta.setText(meta.toString());
        tvMeta.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tvMeta.setTextSize(13f);
        tvMeta.setPadding(0, (int) (6 * d), 0, (int) (8 * d));
        root.addView(tvMeta);

        TextView tvStatus = new TextView(this);
        tvStatus.setText("Status: " + formatStatusLabel(status));
        boolean isGood = "LUNAS".equals(status) || "MENUNGGU_PEMBAYARAN".equals(status);
        tvStatus.setTextColor(ContextCompat.getColor(this, isGood ? R.color.status_tersedia : R.color.primary));
        tvStatus.setTextSize(13f);
        tvStatus.setTypeface(null, android.graphics.Typeface.BOLD);
        root.addView(tvStatus);

        if (ownerNote != null && !ownerNote.isEmpty()) {
            TextView tvNote = new TextView(this);
            tvNote.setText("Catatan Pemilik: " + ownerNote);
            tvNote.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            tvNote.setTextSize(12f);
            tvNote.setPadding(0, (int) (4 * d), 0, 0);
            root.addView(tvNote);
        }

        if (invoice != null) {
            String invNo = getStr(invoice, "invoice_number", "-");
            String invStatus = getStr(invoice, "status", "BELUM_BAYAR");
            String proofUrl = getStr(invoice, "payment_proof_url", null);
            TextView tvInv = new TextView(this);
            tvInv.setText("Tagihan: " + invNo + " (" + formatStatusLabel(invStatus) + ")");
            tvInv.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
            tvInv.setTextSize(12f);
            tvInv.setPadding(0, (int) (6 * d), 0, 0);
            root.addView(tvInv);

            if (proofUrl != null && !proofUrl.isEmpty()) {
                TextView tvProof = new TextView(this);
                tvProof.setText("Lihat Bukti Transfer ↗");
                tvProof.setTextColor(ContextCompat.getColor(this, R.color.primary));
                tvProof.setTextSize(12f);
                tvProof.setTypeface(null, android.graphics.Typeface.BOLD);
                tvProof.setPadding(0, (int) (4 * d), 0, 0);
                tvProof.setOnClickListener(v -> {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(proofUrl)));
                    } catch (Exception e) {
                        Toast.makeText(this, proofUrl, Toast.LENGTH_LONG).show();
                    }
                });
                root.addView(tvProof);
            }
        }

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        actLp.topMargin = (int) (10 * d);
        actions.setLayoutParams(actLp);

        if ("owner".equals(scope)) {
            if ("MENUNGGU_KONFIRMASI".equals(status)) {
                addButton(actions, "Setujui", true, v -> showOwnerDecisionDialog(bookingId, true));
                addButton(actions, "Tolak", false, v -> showOwnerDecisionDialog(bookingId, false));
            } else if (invoice != null && "MENUNGGU_VERIFIKASI".equals(getStr(invoice, "status", ""))) {
                long invId = getLong(invoice, "id", 0);
                addButton(actions, "Verifikasi Lunas", true, v -> AppDialogHelper.showConfirm(
                        this, "Verifikasi Pembayaran Lunas?",
                        "Bukti transfer akan ditandai lunas dan kontrak sewa penghuni diaktifkan.",
                        "Ya, Verifikasi", () -> verifyInvoice(invId, true, null)));
                addButton(actions, "Tolak Bukti", false, v -> showRejectProofDialog(invId));
            } else if ("LUNAS".equals(status)) {
                addButton(actions, "E-Contract", false, v -> showContractDialog(bookingId));
                addButton(actions, "Tagihan Bln Berikut", true, v -> AppDialogHelper.showConfirm(
                        this, "Buat Tagihan Bulan Berikutnya?",
                        "Tagihan sewa baru untuk periode berikutnya akan diterbitkan kepada penyewa.",
                        "Ya, Buat Tagihan", () -> generateNextInvoice(bookingId)));
            }
        } else {
            if (invoice != null && ("BELUM_BAYAR".equals(getStr(invoice, "status", ""))
                    || "DITOLAK".equals(getStr(invoice, "status", "")))) {
                long invId = getLong(invoice, "id", 0);
                addButton(actions, "Unggah Bukti Bayar", true, v -> {
                    pendingProofInvoiceId = invId;
                    proofPicker.launch("image/*");
                });
            }
            if ("LUNAS".equals(status)) {
                addButton(actions, "Lihat E-Contract", false, v -> showContractDialog(bookingId));
            }
            if ("MENUNGGU_KONFIRMASI".equals(status) || "MENUNGGU_PEMBAYARAN".equals(status)) {
                addButton(actions, "Batalkan", false, v -> AppDialogHelper.showConfirm(
                        this, "Batalkan Booking?", "Pengajuan booking ini akan dibatalkan.", "Ya, Batalkan",
                        () -> cancelBooking(bookingId)));
            }
        }

        if (actions.getChildCount() > 0) root.addView(actions);
        card.addView(root);
        return card;
    }

    private void addButton(LinearLayout parent, String text, boolean primary, View.OnClickListener listener) {
        MaterialButton btn = new MaterialButton(this, null,
                primary ? com.google.android.material.R.attr.materialButtonStyle
                        : com.google.android.material.R.attr.materialButtonOutlinedStyle);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        if (parent.getChildCount() > 0) {
            lp.setMarginStart((int) (8 * getResources().getDisplayMetrics().density));
        }
        btn.setLayoutParams(lp);
        btn.setText(text);
        btn.setTextSize(12f);
        btn.setOnClickListener(listener);
        parent.addView(btn);
    }

    private void showOwnerDecisionDialog(long bookingId, boolean approve) {
        EditText etNote = new EditText(this);
        etNote.setHint(approve ? "Instruksi transfer (misal: BCA 123456 a.n. Pemilik)" : "Alasan penolakan");
        etNote.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);

        new MaterialAlertDialogBuilder(this)
                .setTitle(approve ? "Setujui Booking & Buat Tagihan" : "Tolak Booking")
                .setView(etNote)
                .setPositiveButton(approve ? "Setujui" : "Tolak", (d, w) -> {
                    JsonObject body = new JsonObject();
                    body.addProperty("decision", approve ? "DISETUJUI" : "DITOLAK");
                    String note = etNote.getText().toString().trim();
                    if (!note.isEmpty()) body.addProperty("owner_note", note);
                    bookingService.decideBooking(bookingId, body).enqueue(refreshCallback("Booking diperbarui."));
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showRejectProofDialog(long invoiceId) {
        EditText etNote = new EditText(this);
        etNote.setHint("Alasan penolakan bukti (misal: nominal tidak sesuai)");
        new MaterialAlertDialogBuilder(this)
                .setTitle("Tolak Bukti Pembayaran")
                .setView(etNote)
                .setPositiveButton("Tolak Bukti", (d, w) -> verifyInvoice(invoiceId, false, etNote.getText().toString().trim()))
                .setNegativeButton("Batal", null)
                .show();
    }

    private void verifyInvoice(long invoiceId, boolean approved, String note) {
        JsonObject body = new JsonObject();
        body.addProperty("approved", approved);
        if (note != null && !note.isEmpty()) body.addProperty("note", note);
        bookingService.verifyInvoice(invoiceId, body).enqueue(refreshCallback(
                approved ? "Pembayaran terverifikasi LUNAS." : "Bukti pembayaran ditolak."));
    }

    private void cancelBooking(long bookingId) {
        bookingService.cancelBooking(bookingId).enqueue(refreshCallback("Booking dibatalkan."));
    }

    private void generateNextInvoice(long bookingId) {
        bookingService.generateNextInvoice(bookingId).enqueue(refreshCallback("Tagihan bulan berikutnya diterbitkan."));
    }

    private void showContractDialog(long bookingId) {
        pbLoading.setVisibility(View.VISIBLE);
        bookingService.getBookingContract(bookingId).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (!response.isSuccessful() || response.body() == null
                        || !response.body().has("data") || !response.body().get("data").isJsonObject()) {
                    Toast.makeText(BookingListActivity.this, "E-Contract belum tersedia (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                    return;
                }
                JsonObject c = response.body().getAsJsonObject("data");
                String msg = "No. Kontrak: " + getStr(c, "contract_number", "-") + "\n"
                        + "Status: " + getStr(c, "status", "-") + "\n\n"
                        + "Kost: " + getStr(c, "kost_name", "-") + "\n"
                        + "Alamat: " + getStr(c, "kost_address", "-") + "\n"
                        + "Unit: " + getStr(c, "room_name", "-") + " (" + getStr(c, "room_type", "-") + ")\n\n"
                        + "Penyewa: " + getStr(c, "tenant_name", "-") + " (" + getStr(c, "tenant_phone", "-") + ")\n"
                        + "Pemilik: " + getStr(c, "owner_name", "-") + " (" + getStr(c, "owner_phone", "-") + ")\n\n"
                        + "Mulai Sewa: " + getStr(c, "check_in_date", "-") + " (" + getLong(c, "duration_months", 1) + " bulan)\n"
                        + "Harga/Bulan: " + FormatUtil.formatRupiah(Math.round(getDouble(c, "monthly_price", 0))) + "\n"
                        + "Deposit: " + FormatUtil.formatRupiah(Math.round(getDouble(c, "deposit_amount", 0)));
                new MaterialAlertDialogBuilder(BookingListActivity.this)
                        .setTitle("E-Contract Sewa Kost")
                        .setMessage(msg)
                        .setPositiveButton("Tutup", null)
                        .show();
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                Toast.makeText(BookingListActivity.this, "Gagal memuat E-Contract: " + t.getMessage(), Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void onProofImagePicked(Uri uri) {
        if (uri == null || pendingProofInvoiceId <= 0) return;
        long invoiceId = pendingProofInvoiceId;
        pendingProofInvoiceId = -1;
        pbLoading.setVisibility(View.VISIBLE);
        Toast.makeText(this, "Mengunggah bukti transfer...", Toast.LENGTH_SHORT).show();

        new VerificationRepository(this).upload(uri, "bukti_bayar", new DataCallback<String>() {
            @Override
            public void onSuccess(String url) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                EditText etNote = new EditText(BookingListActivity.this);
                etNote.setHint("Catatan transfer (nama pengirim / bank)");
                new MaterialAlertDialogBuilder(BookingListActivity.this)
                        .setTitle("Kirim Bukti Pembayaran")
                        .setView(etNote)
                        .setPositiveButton("Kirim", (d, w) -> {
                            JsonObject body = new JsonObject();
                            body.addProperty("payment_proof_url", url);
                            body.addProperty("payment_method", "TRANSFER_MANUAL");
                            String note = etNote.getText().toString().trim();
                            if (!note.isEmpty()) body.addProperty("payment_note", note);
                            bookingService.submitInvoiceProof(invoiceId, body)
                                    .enqueue(refreshCallback("Bukti pembayaran dikirim."));
                        })
                        .setNegativeButton("Batal", null)
                        .show();
            }

            @Override
            public void onError(String message) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                Toast.makeText(BookingListActivity.this, "Gagal unggah bukti: " + message, Toast.LENGTH_LONG).show();
            }
        });
    }

    private Callback<JsonObject> refreshCallback(String okMsg) {
        return new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful()) {
                    Toast.makeText(BookingListActivity.this, okMsg, Toast.LENGTH_SHORT).show();
                    loadBookings();
                } else {
                    Toast.makeText(BookingListActivity.this, "Gagal memproses (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                Toast.makeText(BookingListActivity.this, "Koneksi gagal: " + t.getMessage(), Toast.LENGTH_SHORT).show();
            }
        };
    }

    private static String formatStatusLabel(String s) {
        switch (s) {
            case "MENUNGGU_KONFIRMASI": return "Menunggu Konfirmasi Pemilik";
            case "MENUNGGU_PEMBAYARAN": return "Menunggu Pembayaran";
            case "MENUNGGU_VERIFIKASI": return "Menunggu Verifikasi Pemilik";
            case "BELUM_BAYAR": return "Belum Dibayar";
            case "LUNAS": return "Lunas / Aktif";
            case "DITOLAK": return "Ditolak";
            case "DIBATALKAN": return "Dibatalkan";
            default: return s;
        }
    }

    private static String getStr(JsonObject obj, String key, String fallback) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsString() : fallback;
    }

    private static long getLong(JsonObject obj, String key, long fallback) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsLong() : fallback;
    }

    private static double getDouble(JsonObject obj, String key, double fallback) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsDouble() : fallback;
    }
}
