package com.carikostkita.ui.utility;

import android.os.Bundle;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import com.carikostkita.R;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.KostDto;
import com.carikostkita.data.remote.dto.KostListResponse;
import com.carikostkita.data.remote.dto.LivingCostCalculatorRequest;
import com.carikostkita.util.FormatUtil;
import com.google.android.material.button.MaterialButton;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur E (Iqbal): Halaman khusus Pencari untuk Kalkulator Biaya Hidup Kost (diakses dari Profil). */
public class LivingCostCalculatorActivity extends AppCompatActivity {

    private static final String[] CAMPUS_CODES = {"UNRI", "UIN", "UIR", "PCR", "UMRI", "UNILAK", "LP3I", "SUDIRMAN"};
    private static final String[] CAMPUS_LABELS = {
            "UNRI - Bina Widya (Panam)",
            "UIN Suska Riau (Panam)",
            "UIR - Kaharuddin Nasution",
            "Politeknik Caltex Riau (Rumbai)",
            "UMRI - Tuanku Tambusai",
            "Univ. Lancang Kuning (Rumbai)",
            "LP3I Pekanbaru (Bukit Raya)",
            "Pusat Kota / Jl. Sudirman"
    };
    private static final String[] TRANSPORT_MODES = {"TRANS_METRO", "MOTOR", "OJOL", "JALAN_KAKI"};
    private static final String[] TRANSPORT_LABELS = {
            "Trans Metro Pekanbaru (Rp4.000/trip)",
            "Motor Pribadi (Estimasi BBM)",
            "Ojek Online (Tarif jarak)",
            "Jalan Kaki (Rp0)"
    };

    private Spinner spKost;
    private Spinner spCampus;
    private Spinner spTransport;
    private TextView tvKostFees;
    private View layoutManualInputs;
    private EditText etManualRent;
    private EditText etManualUtility;
    private EditText etManualDistance;
    private EditText etDays;
    private EditText etExtraBudget;
    private MaterialButton btnSubmit;
    private View cardResult;
    private TextView tvTotalMonthly;
    private TextView tvBreakdown;

    private final List<KostDto> loadedKosts = new ArrayList<>();
    private final List<String> kostSpinnerLabels = new ArrayList<>();
    private String nearestTmpInfo = null;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_living_cost_calculator);

        ImageButton btnBack = findViewById(R.id.btn_calc_back);
        if (btnBack != null) btnBack.setOnClickListener(v -> finish());

        spKost = findViewById(R.id.sp_calc_kost);
        spCampus = findViewById(R.id.sp_calc_campus);
        spTransport = findViewById(R.id.sp_calc_transport);
        tvKostFees = findViewById(R.id.tv_calc_kost_fees);
        layoutManualInputs = findViewById(R.id.layout_calc_manual_inputs);
        etManualRent = findViewById(R.id.et_calc_manual_rent);
        etManualUtility = findViewById(R.id.et_calc_manual_utility);
        etManualDistance = findViewById(R.id.et_calc_manual_distance);
        etDays = findViewById(R.id.et_calc_days);
        etExtraBudget = findViewById(R.id.et_calc_extra_budget);
        btnSubmit = findViewById(R.id.btn_calc_submit);
        cardResult = findViewById(R.id.card_calc_result);
        tvTotalMonthly = findViewById(R.id.tv_calc_total_monthly);
        tvBreakdown = findViewById(R.id.tv_calc_breakdown);

        spCampus.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, CAMPUS_LABELS));
        spTransport.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, TRANSPORT_LABELS));

        kostSpinnerLabels.add("Simulasi Mandiri (Input Sewa Sendiri)");
        updateKostSpinner();
        layoutManualInputs.setVisibility(View.VISIBLE);

        spKost.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int position, long id) {
                if (position <= 0 || position > loadedKosts.size()) {
                    layoutManualInputs.setVisibility(View.VISIBLE);
                    tvKostFees.setVisibility(View.GONE);
                    nearestTmpInfo = null;
                } else {
                    layoutManualInputs.setVisibility(View.GONE);
                    KostDto selected = loadedKosts.get(position - 1);
                    loadSelectedKostFees(selected);
                    loadNearestTmpStop(selected);
                }
            }

            @Override
            public void onNothingSelected(AdapterView<?> parent) {}
        });

        btnSubmit.setOnClickListener(v -> handleCalculate());
        View btnHemat = findViewById(R.id.btn_preset_hemat);
        View btnStandar = findViewById(R.id.btn_preset_standar);
        View btnNyaman = findViewById(R.id.btn_preset_nyaman);
        if (btnHemat != null) btnHemat.setOnClickListener(v -> etExtraBudget.setText("450000"));
        if (btnStandar != null) btnStandar.setOnClickListener(v -> etExtraBudget.setText("650000"));
        if (btnNyaman != null) btnNyaman.setOnClickListener(v -> etExtraBudget.setText("1000000"));
        loadPublicKosts();
    }

    private void updateKostSpinner() {
        spKost.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, kostSpinnerLabels));
    }

    private void loadPublicKosts() {
        SupabaseClient.getInstance()
                .createKostService()
                .listPublicKosts(null, null, null, null, null, null, null, null, null, "TERBARU", 1, 50)
                .enqueue(new Callback<KostListResponse>() {
                    @Override
                    public void onResponse(Call<KostListResponse> call, Response<KostListResponse> response) {
                        if (isFinishing() || !response.isSuccessful() || response.body() == null || response.body().data == null) {
                            return;
                        }
                        loadedKosts.clear();
                        kostSpinnerLabels.clear();
                        kostSpinnerLabels.add("Simulasi Mandiri (Input Sewa Sendiri)");
                        for (KostDto dto : response.body().data) {
                            if (dto == null || dto.id == null) continue;
                            loadedKosts.add(dto);
                            String title = dto.namaKost != null ? dto.namaKost : ("Kost #" + dto.id);
                            String priceText = dto.harga != null && dto.harga > 0
                                    ? " (" + FormatUtil.formatRupiah(Math.round(dto.harga)) + ")"
                                    : "";
                            kostSpinnerLabels.add(title + priceText);
                        }
                        updateKostSpinner();
                        if (!loadedKosts.isEmpty()) {
                            spKost.setSelection(1);
                        }
                    }

                    @Override
                    public void onFailure(Call<KostListResponse> call, Throwable t) {
                        // Tetap bisa pakai mode Simulasi Mandiri jika offline
                    }
                });
    }

    private void loadSelectedKostFees(KostDto kost) {
        if (kost == null || kost.id == null) return;
        long kostId;
        try {
            kostId = Long.parseLong(kost.id);
        } catch (NumberFormatException e) {
            return;
        }
        tvKostFees.setText("Memuat komponen utilitas kost...");
        tvKostFees.setVisibility(View.VISIBLE);

        SupabaseClient.getInstance()
                .createUtilityService()
                .listPublicKostFees(kostId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        if (!response.isSuccessful() || response.body() == null) {
                            tvKostFees.setText("Komponen utilitas terpisah belum diatur pemilik.");
                            return;
                        }
                        JsonArray arr = response.body().has("data") && response.body().get("data").isJsonArray()
                                ? response.body().getAsJsonArray("data") : null;
                        if (arr == null || arr.size() == 0) {
                            tvKostFees.setText("Komponen utilitas terpisah belum diatur pemilik.");
                            return;
                        }
                        StringBuilder sb = new StringBuilder("Komponen Utilitas Kost:\n");
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            JsonObject f = el.getAsJsonObject();
                            String name = f.has("name") && !f.get("name").isJsonNull() ? f.get("name").getAsString() : "Biaya";
                            String btype = f.has("billing_type") && !f.get("billing_type").isJsonNull() ? f.get("billing_type").getAsString() : "";
                            double amt = f.has("amount") && !f.get("amount").isJsonNull() ? f.get("amount").getAsDouble() : 0;
                            sb.append("• ").append(name).append(": ");
                            if ("INCLUDED".equalsIgnoreCase(btype)) {
                                sb.append("Termasuk sewa");
                            } else {
                                sb.append(FormatUtil.formatRupiah(Math.round(amt)));
                            }
                            sb.append("\n");
                        }
                        tvKostFees.setText(sb.toString().trim());
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) {
                            tvKostFees.setText("Gagal memuat komponen utilitas (perhitungan tetap tersedia).");
                        }
                    }
                });
    }

    /** Sinergi Fitur E + Fitur J: muat Halte Trans Metro Pekanbaru terdekat untuk kost terpilih. */
    private void loadNearestTmpStop(KostDto kost) {
        nearestTmpInfo = null;
        if (kost == null || kost.id == null) return;
        long kostId;
        try {
            kostId = Long.parseLong(kost.id);
        } catch (NumberFormatException e) {
            return;
        }
        SupabaseClient.getInstance()
                .createLandmarkService()
                .getKostLandmarks(kostId, 6.0, "HALTE_TMP", 1)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing() || !response.isSuccessful() || response.body() == null) return;
                        JsonObject d = response.body().has("data") && response.body().get("data").isJsonObject()
                                ? response.body().getAsJsonObject("data") : null;
                        if (d == null || !d.has("nearest_tmp_stops") || !d.get("nearest_tmp_stops").isJsonArray()) return;
                        JsonArray stops = d.getAsJsonArray("nearest_tmp_stops");
                        if (stops.size() == 0 || !stops.get(0).isJsonObject()) return;
                        JsonObject s = stops.get(0).getAsJsonObject();
                        String name = s.has("name") && !s.get("name").isJsonNull() ? s.get("name").getAsString() : "Halte TMP";
                        String corridor = s.has("corridor_info") && !s.get("corridor_info").isJsonNull()
                                ? " (" + s.get("corridor_info").getAsString() + ")" : "";
                        double dist = getDouble(s, "distance_km");
                        int walk = s.has("walking_minutes") && !s.get("walking_minutes").isJsonNull()
                                ? s.get("walking_minutes").getAsInt() : 0;
                        nearestTmpInfo = name + corridor + " • " + String.format(Locale.US, "%.1f km", dist)
                                + " (~" + walk + " mnt jalan kaki)";
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        // Opsional, abaikan diam-diam
                    }
                });
    }

    private void handleCalculate() {
        int campusIdx = Math.max(0, Math.min(CAMPUS_CODES.length - 1, spCampus.getSelectedItemPosition()));
        int modeIdx = Math.max(0, Math.min(TRANSPORT_MODES.length - 1, spTransport.getSelectedItemPosition()));
        String campusCode = CAMPUS_CODES[campusIdx];
        String transportMode = TRANSPORT_MODES[modeIdx];
        int days = parseIntSafe(etDays.getText().toString(), 22, 0, 31);
        double extraBudget = parseDoubleSafe(etExtraBudget.getText().toString(), 600000);

        int kostPos = spKost.getSelectedItemPosition();
        if (kostPos <= 0 || kostPos > loadedKosts.size()) {
            calculateManual(campusCode, transportMode, days, extraBudget);
            return;
        }

        KostDto selected = loadedKosts.get(kostPos - 1);
        long kostId;
        try {
            kostId = Long.parseLong(selected.id);
        } catch (NumberFormatException e) {
            calculateManual(campusCode, transportMode, days, extraBudget);
            return;
        }

        btnSubmit.setEnabled(false);
        btnSubmit.setText("Menghitung...");

        LivingCostCalculatorRequest req =
                new LivingCostCalculatorRequest(kostId, campusCode, transportMode, days, extraBudget);

        SupabaseClient.getInstance()
                .createUtilityService()
                .calculateLivingCost(req)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        btnSubmit.setEnabled(true);
                        btnSubmit.setText("Hitung Estimasi Biaya Hidup");
                        if (!response.isSuccessful() || response.body() == null
                                || !response.body().has("data")
                                || !response.body().get("data").isJsonObject()) {
                            Toast.makeText(LivingCostCalculatorActivity.this,
                                    "Gagal menghitung dari server, coba lagi.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        JsonObject d = response.body().getAsJsonObject("data");
                        long rent = Math.round(getDouble(d, "base_rent"));
                        long util = Math.round(getDouble(d, "mandatory_fees_total") + getDouble(d, "optional_fees_total"));
                        long oneTime = Math.round(getDouble(d, "one_time_fees_total"));
                        long transport = Math.round(getDouble(d, "estimated_transport_monthly"));
                        long extra = Math.round(getDouble(d, "extra_monthly_budget"));
                        long total = Math.round(getDouble(d, "total_monthly_living_cost"));
                        long firstMonth = Math.round(getDouble(d, "first_month_total_estimate"));

                        String distStr = d.has("campus_distance_km") && !d.get("campus_distance_km").isJsonNull()
                                ? String.format(Locale.US, " (%.1f km)", d.get("campus_distance_km").getAsDouble())
                                : "";

                        StringBuilder sb = new StringBuilder();
                        sb.append("• Sewa kamar: ").append(FormatUtil.formatRupiah(rent)).append("\n");
                        sb.append("• Utilitas kost: ").append(FormatUtil.formatRupiah(util)).append("\n");
                        sb.append("• Ongkos ke ").append(campusCode).append(distStr)
                                .append(" (").append(days).append(" hr): ").append(FormatUtil.formatRupiah(transport)).append("\n");
                        sb.append("• Makan & harian: ").append(FormatUtil.formatRupiah(extra));
                        if (oneTime > 0) {
                            sb.append("\n\nBiaya awal sekali bayar: ").append(FormatUtil.formatRupiah(oneTime));
                            sb.append("\nEstimasi total bulan pertama: ").append(FormatUtil.formatRupiah(firstMonth));
                        }
                        if ("TRANS_METRO".equals(transportMode) && nearestTmpInfo != null) {
                            sb.append("\n\nHalte Trans Metro Terdekat:\n").append(nearestTmpInfo);
                        }

                        tvTotalMonthly.setText(FormatUtil.formatRupiah(total));
                        tvBreakdown.setText(sb.toString());
                        cardResult.setVisibility(View.VISIBLE);
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnSubmit.setEnabled(true);
                        btnSubmit.setText("Hitung Estimasi Biaya Hidup");
                        Toast.makeText(LivingCostCalculatorActivity.this,
                                "Koneksi bermasalah. Silakan coba lagi atau gunakan Simulasi Mandiri.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private void calculateManual(String campusCode, String transportMode, int days, double extraBudget) {
        double rent = parseDoubleSafe(etManualRent.getText().toString(), 850000);
        double util = parseDoubleSafe(etManualUtility.getText().toString(), 200000);
        double distKm = parseDoubleSafe(etManualDistance.getText().toString(), 2.5);

        double transport = 0;
        if (days > 0 && !"JALAN_KAKI".equals(transportMode)) {
            if ("TRANS_METRO".equals(transportMode)) {
                transport = 4000.0 * 2 * days;
            } else if (distKm > 0) {
                if ("MOTOR".equals(transportMode)) {
                    transport = Math.max(2000.0, distKm * 1000.0) * 2 * days;
                } else {
                    transport = (8000.0 + distKm * 2500.0) * 2 * days;
                }
            }
        }

        long total = Math.round(rent + util + transport + extraBudget);
        String sb = "• Sewa kamar: " + FormatUtil.formatRupiah(Math.round(rent))
                + "\n• Utilitas bulanan: " + FormatUtil.formatRupiah(Math.round(util))
                + "\n• Ongkos ke " + campusCode + " (" + String.format(Locale.US, "%.1f km", distKm) + ", " + days + " hr): "
                + FormatUtil.formatRupiah(Math.round(transport))
                + "\n• Makan & harian: " + FormatUtil.formatRupiah(Math.round(extraBudget));

        tvTotalMonthly.setText(FormatUtil.formatRupiah(total));
        tvBreakdown.setText(sb);
        cardResult.setVisibility(View.VISIBLE);
    }

    private static double getDouble(JsonObject obj, String key) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsDouble() : 0.0;
    }

    private static int parseIntSafe(String raw, int fallback, int min, int max) {
        try {
            int val = Integer.parseInt(raw.trim());
            return Math.max(min, Math.min(max, val));
        } catch (Exception e) {
            return fallback;
        }
    }

    private static double parseDoubleSafe(String raw, double fallback) {
        try {
            double val = Double.parseDouble(raw.trim());
            return Math.max(0.0, val);
        } catch (Exception e) {
            return fallback;
        }
    }
}
