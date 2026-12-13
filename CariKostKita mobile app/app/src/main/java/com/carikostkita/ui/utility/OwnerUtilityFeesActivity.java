package com.carikostkita.ui.utility;

import android.os.Bundle;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import com.carikostkita.R;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.util.FormatUtil;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur E & J (Iqbal) Mode Pemilik Android: Kelola Komponen Biaya Utilitas & Sinkronisasi Halte TMP. */
public class OwnerUtilityFeesActivity extends AppCompatActivity {

    private static final String[] FEE_CATEGORIES = {"LISTRIK", "AIR", "WIFI", "KEBERSIHAN", "PARKIR", "KEAMANAN", "LAINNYA"};
    private static final String[] BILLING_TYPES = {"FIXED_MONTHLY", "USAGE_ESTIMATE", "INCLUDED", "ONE_TIME"};
    private static final String[] BILLING_LABELS = {
            "Tetap / Bulan",
            "Estimasi Pemakaian / Bulan",
            "Sudah Termasuk Sewa (Gratis)",
            "Sekali Bayar di Awal"
    };

    private Spinner spKost;
    private LinearLayout containerFees;
    private MaterialButton btnAddFee;
    private MaterialButton btnSyncLandmarks;

    private final List<Long> ownerKostIds = new ArrayList<>();
    private final List<String> ownerKostNames = new ArrayList<>();
    private long selectedKostId = -1L;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_owner_utility_fees);

        ImageButton btnBack = findViewById(R.id.btn_owner_util_back);
        if (btnBack != null) btnBack.setOnClickListener(v -> finish());

        spKost = findViewById(R.id.sp_owner_util_kost);
        containerFees = findViewById(R.id.container_owner_fees);
        btnAddFee = findViewById(R.id.btn_owner_add_fee);
        btnSyncLandmarks = findViewById(R.id.btn_owner_sync_landmarks);

        btnAddFee.setOnClickListener(v -> {
            if (selectedKostId <= 0) {
                Toast.makeText(this, "Pilih properti kost terlebih dahulu.", Toast.LENGTH_SHORT).show();
                return;
            }
            showAddFeeDialog();
        });

        btnSyncLandmarks.setOnClickListener(v -> {
            if (selectedKostId <= 0) {
                Toast.makeText(this, "Pilih properti kost terlebih dahulu.", Toast.LENGTH_SHORT).show();
                return;
            }
            syncKostLandmarks();
        });

        spKost.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (position >= 0 && position < ownerKostIds.size()) {
                    selectedKostId = ownerKostIds.get(position);
                    loadOwnerFees();
                }
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });

        loadOwnerKosts();
    }

    private void loadOwnerKosts() {
        String token = new SessionManager(this).getAccessToken();
        if (token == null || token.trim().isEmpty()) {
            showHint("Silakan masuk sebagai pemilik kost terlebih dahulu.");
            return;
        }
        showHint("Memuat daftar properti Anda...");
        SupabaseClient.getInstance()
                .createOwnerKostService()
                .listMyOwnerKosts("Bearer " + token, 1, 100)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        if (!response.isSuccessful() || response.body() == null
                                || !response.body().has("data")
                                || !response.body().get("data").isJsonArray()) {
                            showHint("Belum ada properti kost yang terdaftar.");
                            return;
                        }
                        ownerKostIds.clear();
                        ownerKostNames.clear();
                        JsonArray arr = response.body().getAsJsonArray("data");
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            JsonObject obj = el.getAsJsonObject();
                            long id = obj.has("id") && !obj.get("id").isJsonNull() ? obj.get("id").getAsLong() : -1L;
                            if (id <= 0) continue;
                            String name = obj.has("name") && !obj.get("name").isJsonNull()
                                    ? obj.get("name").getAsString() : ("Kost #" + id);
                            ownerKostIds.add(id);
                            ownerKostNames.add(name);
                        }
                        if (ownerKostIds.isEmpty()) {
                            showHint("Anda belum memiliki properti kost.");
                            return;
                        }
                        spKost.setAdapter(new ArrayAdapter<>(
                                OwnerUtilityFeesActivity.this,
                                android.R.layout.simple_spinner_dropdown_item,
                                ownerKostNames));
                        selectedKostId = ownerKostIds.get(0);
                        loadOwnerFees();
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) showHint("Gagal memuat daftar properti.");
                    }
                });
    }

    private void loadOwnerFees() {
        if (selectedKostId <= 0) return;
        showHint("Memuat komponen biaya utilitas...");
        SupabaseClient.getInstance()
                .createUtilityService()
                .listOwnerKostFees(selectedKostId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        containerFees.removeAllViews();
                        if (!response.isSuccessful() || response.body() == null
                                || !response.body().has("data")
                                || !response.body().get("data").isJsonArray()) {
                            showHint("Belum ada komponen biaya utilitas untuk kost ini.");
                            return;
                        }
                        JsonArray arr = response.body().getAsJsonArray("data");
                        if (arr.size() == 0) {
                            showHint("Belum ada komponen biaya utilitas. Ketuk 'Tambah Biaya' untuk menambahkan.");
                            return;
                        }
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            containerFees.addView(buildFeeCard(el.getAsJsonObject()));
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) showHint("Gagal memuat komponen biaya.");
                    }
                });
    }

    private View buildFeeCard(JsonObject fee) {
        float d = getResources().getDisplayMetrics().density;
        long feeId = fee.has("id") && !fee.get("id").isJsonNull() ? fee.get("id").getAsLong() : -1L;
        String name = fee.has("name") && !fee.get("name").isJsonNull() ? fee.get("name").getAsString() : "Komponen";
        String cat = fee.has("category") && !fee.get("category").isJsonNull() ? fee.get("category").getAsString() : "LAINNYA";
        String btype = fee.has("billing_type") && !fee.get("billing_type").isJsonNull() ? fee.get("billing_type").getAsString() : "FIXED_MONTHLY";
        double amt = fee.has("amount") && !fee.get("amount").isJsonNull() ? fee.get("amount").getAsDouble() : 0;

        MaterialCardView card = new MaterialCardView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) (10 * d);
        card.setLayoutParams(lp);
        card.setRadius(14 * d);
        card.setCardElevation(0);
        card.setCardBackgroundColor(ContextCompat.getColor(this, R.color.surface));
        card.setStrokeColor(ContextCompat.getColor(this, R.color.border));
        card.setStrokeWidth((int) (1 * d));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (14 * d);
        row.setPadding(pad, pad, pad, pad);

        TextView tvTitle = new TextView(this);
        tvTitle.setText(name + " (" + cat + ")");
        tvTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvTitle.setTextSize(13f);
        tvTitle.setTypeface(null, android.graphics.Typeface.BOLD);
        row.addView(tvTitle);

        TextView tvSub = new TextView(this);
        String priceLabel = "INCLUDED".equalsIgnoreCase(btype)
                ? "Sudah termasuk sewa"
                : FormatUtil.formatRupiah(Math.round(amt)) + " • " + btype;
        tvSub.setText(priceLabel + " • Ketuk tahan untuk hapus");
        tvSub.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tvSub.setTextSize(12f);
        row.addView(tvSub);

        card.addView(row);
        if (feeId > 0) {
            card.setOnLongClickListener(v -> {
                new MaterialAlertDialogBuilder(this)
                        .setTitle("Hapus Komponen Biaya?")
                        .setMessage("Hapus \"" + name + "\" dari daftar utilitas kost ini?")
                        .setPositiveButton("Hapus", (dlg, w) -> deleteFee(feeId))
                        .setNegativeButton("Batal", null)
                        .show();
                return true;
            });
        }
        return card;
    }

    private void showAddFeeDialog() {
        float d = getResources().getDisplayMetrics().density;
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (18 * d);
        form.setPadding(pad, (int) (8 * d), pad, 0);

        EditText etName = new EditText(this);
        etName.setHint("Nama biaya (mis. Listrik Token / Air / Sampah)");

        Spinner spCat = new Spinner(this);
        spCat.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, FEE_CATEGORIES));

        Spinner spBill = new Spinner(this);
        spBill.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, BILLING_LABELS));

        EditText etAmount = new EditText(this);
        etAmount.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        etAmount.setHint("Nominal (Rp), isi 0 jika termasuk sewa");
        etAmount.setText("100000");

        form.addView(etName);
        form.addView(spCat);
        form.addView(spBill);
        form.addView(etAmount);

        new MaterialAlertDialogBuilder(this)
                .setTitle("Tambah Komponen Biaya Utilitas")
                .setView(form)
                .setPositiveButton("Simpan", (dlg, which) -> {
                    String name = etName.getText().toString().trim();
                    if (name.length() < 2) {
                        Toast.makeText(this, "Nama komponen minimal 2 karakter.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String cat = FEE_CATEGORIES[Math.max(0, spCat.getSelectedItemPosition())];
                    String bill = BILLING_TYPES[Math.max(0, spBill.getSelectedItemPosition())];
                    double amt = 0;
                    try {
                        amt = Double.parseDouble(etAmount.getText().toString().trim());
                    } catch (NumberFormatException ignored) {}
                    if ("INCLUDED".equals(bill)) amt = 0;

                    JsonObject payload = new JsonObject();
                    payload.addProperty("name", name);
                    payload.addProperty("category", cat);
                    payload.addProperty("billing_type", bill);
                    payload.addProperty("amount", Math.max(0, amt));
                    payload.addProperty("unit_label", "per bulan");
                    payload.addProperty("is_mandatory", true);
                    payload.addProperty("is_active", true);

                    SupabaseClient.getInstance()
                            .createUtilityService()
                            .createOwnerKostFee(selectedKostId, payload)
                            .enqueue(new Callback<JsonObject>() {
                                @Override
                                public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                                    if (isFinishing()) return;
                                    if (response.isSuccessful()) {
                                        Toast.makeText(OwnerUtilityFeesActivity.this, "Komponen biaya ditambahkan.", Toast.LENGTH_SHORT).show();
                                        loadOwnerFees();
                                    } else {
                                        Toast.makeText(OwnerUtilityFeesActivity.this, "Gagal menyimpan komponen biaya.", Toast.LENGTH_SHORT).show();
                                    }
                                }

                                @Override
                                public void onFailure(Call<JsonObject> call, Throwable t) {
                                    if (!isFinishing()) {
                                        Toast.makeText(OwnerUtilityFeesActivity.this, "Koneksi bermasalah.", Toast.LENGTH_SHORT).show();
                                    }
                                }
                            });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void deleteFee(long feeId) {
        SupabaseClient.getInstance()
                .createUtilityService()
                .deleteOwnerKostFee(selectedKostId, feeId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        if (response.isSuccessful()) {
                            Toast.makeText(OwnerUtilityFeesActivity.this, "Komponen biaya dihapus.", Toast.LENGTH_SHORT).show();
                            loadOwnerFees();
                        } else {
                            Toast.makeText(OwnerUtilityFeesActivity.this, "Gagal menghapus komponen biaya.", Toast.LENGTH_SHORT).show();
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) Toast.makeText(OwnerUtilityFeesActivity.this, "Koneksi bermasalah.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private void syncKostLandmarks() {
        btnSyncLandmarks.setEnabled(false);
        btnSyncLandmarks.setText("Menyinkronkan...");
        SupabaseClient.getInstance()
                .createLandmarkService()
                .syncKostLandmarkDistances(selectedKostId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        btnSyncLandmarks.setEnabled(true);
                        btnSyncLandmarks.setText("Sinkron Halte TMP");
                        if (response.isSuccessful() && response.body() != null) {
                            String msg = response.body().has("message") && !response.body().get("message").isJsonNull()
                                    ? response.body().get("message").getAsString()
                                    : "Berhasil menyinkronkan jarak Halte TMP & fasilitas sekitar.";
                            Toast.makeText(OwnerUtilityFeesActivity.this, msg, Toast.LENGTH_SHORT).show();
                        } else {
                            Toast.makeText(OwnerUtilityFeesActivity.this,
                                    "Gagal sinkronisasi (pastikan koordinat kost sudah diisi).", Toast.LENGTH_SHORT).show();
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnSyncLandmarks.setEnabled(true);
                        btnSyncLandmarks.setText("Sinkron Halte TMP");
                        Toast.makeText(OwnerUtilityFeesActivity.this, "Koneksi bermasalah.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private void showHint(String text) {
        containerFees.removeAllViews();
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tv.setTextSize(13f);
        containerFees.addView(tv);
    }
}
