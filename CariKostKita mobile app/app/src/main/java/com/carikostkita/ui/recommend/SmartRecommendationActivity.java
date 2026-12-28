package com.carikostkita.ui.recommend;

import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiKostService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.ui.detail.DetailKostActivity;
import com.carikostkita.util.FormatUtil;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur C (v2.0): Rekomendasi Kost Cerdas berbasis Weighted Scoring multi-kriteria. */
public class SmartRecommendationActivity extends AppCompatActivity {

    private FastApiKostService kostService;
    private SessionManager sessionManager;

    private SwipeRefreshLayout swipeRefresh;
    private Spinner spCampus;
    private Spinner spGender;
    private EditText etBudget;
    private EditText etFacilities;
    private SeekBar sbPrice;
    private SeekBar sbDistance;
    private SeekBar sbFacilities;
    private SeekBar sbRating;
    private TextView tvWeightPrice;
    private TextView tvWeightDistance;
    private TextView tvWeightFacilities;
    private TextView tvWeightRating;
    private ProgressBar pbLoading;
    private TextView tvStatus;
    private LinearLayout containerResults;

    private final List<String> campusKeys = new ArrayList<>();
    private final List<String> campusLabels = new ArrayList<>();
    private final String[] genderOptions = {"SEMUA", "PUTRI", "PUTRA", "CAMPUR"};

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_smart_recommendation);

        kostService = SupabaseClient.getInstance().createKostService();
        sessionManager = new SessionManager(this);

        findViewById(R.id.btn_smart_rec_back).setOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_smart_rec);
        spCampus = findViewById(R.id.sp_rec_campus);
        spGender = findViewById(R.id.sp_rec_gender);
        etBudget = findViewById(R.id.et_rec_budget);
        etFacilities = findViewById(R.id.et_rec_facilities);
        sbPrice = findViewById(R.id.sb_weight_price);
        sbDistance = findViewById(R.id.sb_weight_distance);
        sbFacilities = findViewById(R.id.sb_weight_facilities);
        sbRating = findViewById(R.id.sb_weight_rating);
        tvWeightPrice = findViewById(R.id.tv_weight_price);
        tvWeightDistance = findViewById(R.id.tv_weight_distance);
        tvWeightFacilities = findViewById(R.id.tv_weight_facilities);
        tvWeightRating = findViewById(R.id.tv_weight_rating);
        pbLoading = findViewById(R.id.pb_smart_rec);
        tvStatus = findViewById(R.id.tv_smart_rec_status);
        containerResults = findViewById(R.id.container_smart_rec_results);

        spGender.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, genderOptions));
        initDefaultCampuses();
        bindWeightSeekBars();

        MaterialButton btnSavePref = findViewById(R.id.btn_rec_save_pref);
        MaterialButton btnCalculate = findViewById(R.id.btn_rec_calculate);
        btnSavePref.setOnClickListener(v -> savePreferences());
        btnCalculate.setOnClickListener(v -> runScoring());
        swipeRefresh.setOnRefreshListener(this::runScoring);

        loadCampusesAndPreferences();
    }

    private void initDefaultCampuses() {
        campusKeys.clear();
        campusLabels.clear();
        campusKeys.add("");
        campusLabels.add("Semua Area Pekanbaru");
        campusKeys.add("UNRI");
        campusLabels.add("Universitas Riau (UNRI Panam)");
        campusKeys.add("UIN_SUSKA");
        campusLabels.add("UIN Suska Riau");
        campusKeys.add("UIR");
        campusLabels.add("Universitas Islam Riau (UIR)");
        campusKeys.add("PCR");
        campusLabels.add("Politeknik Caltex Riau (PCR)");
        campusKeys.add("UMRI");
        campusLabels.add("Universitas Muhammadiyah Riau (UMRI)");
        campusKeys.add("UNILAK");
        campusLabels.add("Universitas Lancang Kuning (Unilak)");
        spCampus.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, campusLabels));
    }

    private void bindWeightSeekBars() {
        SeekBar.OnSeekBarChangeListener listener = new SeekBar.OnSeekBarChangeListener() {
            @Override
            public void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser) {
                updateWeightLabels();
            }

            @Override
            public void onStartTrackingTouch(SeekBar seekBar) {}

            @Override
            public void onStopTrackingTouch(SeekBar seekBar) {}
        };
        sbPrice.setOnSeekBarChangeListener(listener);
        sbDistance.setOnSeekBarChangeListener(listener);
        sbFacilities.setOnSeekBarChangeListener(listener);
        sbRating.setOnSeekBarChangeListener(listener);
        updateWeightLabels();
    }

    private void updateWeightLabels() {
        tvWeightPrice.setText("Bobot Harga: " + sbPrice.getProgress());
        tvWeightDistance.setText("Bobot Jarak Kampus: " + sbDistance.getProgress());
        tvWeightFacilities.setText("Bobot Fasilitas: " + sbFacilities.getProgress());
        tvWeightRating.setText("Bobot Rating: " + sbRating.getProgress());
    }

    private void loadCampusesAndPreferences() {
        kostService.listRecommendationCampuses().enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful() && response.body() != null && response.body().has("data")
                        && response.body().get("data").isJsonArray()) {
                    JsonArray arr = response.body().getAsJsonArray("data");
                    if (arr.size() > 0) {
                        campusKeys.clear();
                        campusLabels.clear();
                        campusKeys.add("");
                        campusLabels.add("Semua Area Pekanbaru");
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            JsonObject c = el.getAsJsonObject();
                            String key = getStr(c, "key", getStr(c, "code", ""));
                            String name = getStr(c, "name", key);
                            if (!key.isEmpty()) {
                                campusKeys.add(key);
                                campusLabels.add(name);
                            }
                        }
                        spCampus.setAdapter(new ArrayAdapter<>(
                                SmartRecommendationActivity.this,
                                android.R.layout.simple_spinner_dropdown_item,
                                campusLabels));
                    }
                }
                if (sessionManager.isLoggedIn()) {
                    loadSavedPreferences();
                } else {
                    runScoring();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                if (sessionManager.isLoggedIn()) {
                    loadSavedPreferences();
                } else {
                    runScoring();
                }
            }
        });
    }

    private void loadSavedPreferences() {
        kostService.getSearchPreferences().enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful() && response.body() != null
                        && response.body().has("data") && response.body().get("data").isJsonObject()) {
                    JsonObject p = response.body().getAsJsonObject("data");
                    double maxBudget = getDouble(p, "max_budget", 0);
                    if (maxBudget > 0) {
                        etBudget.setText(String.valueOf(Math.round(maxBudget)));
                    }
                    String prefCampus = getStr(p, "preferred_campus", "");
                    for (int i = 0; i < campusKeys.size(); i++) {
                        if (campusKeys.get(i).equalsIgnoreCase(prefCampus)) {
                            spCampus.setSelection(i);
                            break;
                        }
                    }
                    String gender = getStr(p, "gender_type", "SEMUA");
                    for (int i = 0; i < genderOptions.length; i++) {
                        if (genderOptions[i].equalsIgnoreCase(gender)) {
                            spGender.setSelection(i);
                            break;
                        }
                    }
                    if (p.has("required_facilities") && p.get("required_facilities").isJsonArray()) {
                        List<String> facs = new ArrayList<>();
                        for (JsonElement el : p.getAsJsonArray("required_facilities")) {
                            if (!el.isJsonNull()) facs.add(el.getAsString());
                        }
                        etFacilities.setText(String.join(", ", facs));
                    }
                    sbPrice.setProgress((int) getLong(p, "weight_price", 35));
                    sbDistance.setProgress((int) getLong(p, "weight_distance", 30));
                    sbFacilities.setProgress((int) getLong(p, "weight_facilities", 20));
                    sbRating.setProgress((int) getLong(p, "weight_rating", 15));
                    updateWeightLabels();
                }
                runScoring();
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (!isFinishing()) runScoring();
            }
        });
    }

    private JsonObject buildCriteriaPayload(boolean forPreferenceSave) {
        JsonObject body = new JsonObject();
        int campusIdx = Math.max(0, spCampus.getSelectedItemPosition());
        String campusKey = campusIdx < campusKeys.size() ? campusKeys.get(campusIdx) : "";
        if (!campusKey.isEmpty()) {
            body.addProperty(forPreferenceSave ? "preferred_campus" : "campus", campusKey);
        }

        int genderIdx = Math.max(0, spGender.getSelectedItemPosition());
        body.addProperty("gender_type", genderOptions[genderIdx]);

        String budgetStr = etBudget.getText().toString().trim();
        if (!budgetStr.isEmpty()) {
            try {
                double val = Double.parseDouble(budgetStr);
                if (val > 0) body.addProperty("max_budget", val);
            } catch (NumberFormatException ignored) {}
        }

        JsonArray facs = new JsonArray();
        String facRaw = etFacilities.getText().toString().trim();
        if (!facRaw.isEmpty()) {
            for (String part : facRaw.split(",")) {
                String clean = part.trim();
                if (!clean.isEmpty()) facs.add(clean);
            }
        }
        body.add("required_facilities", facs);
        body.addProperty("weight_price", sbPrice.getProgress());
        body.addProperty("weight_distance", sbDistance.getProgress());
        body.addProperty("weight_facilities", sbFacilities.getProgress());
        body.addProperty("weight_rating", sbRating.getProgress());
        if (!forPreferenceSave) {
            body.addProperty("include_full", false);
            body.addProperty("limit", 15);
        }
        return body;
    }

    private void savePreferences() {
        if (!sessionManager.isLoggedIn()) {
            Toast.makeText(this, "Masuk akun terlebih dahulu untuk menyimpan preferensi.", Toast.LENGTH_SHORT).show();
            return;
        }
        pbLoading.setVisibility(View.VISIBLE);
        kostService.updateSearchPreferences(buildCriteriaPayload(true)).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (response.isSuccessful()) {
                    Toast.makeText(SmartRecommendationActivity.this, "Preferensi pencarian disimpan.", Toast.LENGTH_SHORT).show();
                    runScoring();
                } else {
                    Toast.makeText(SmartRecommendationActivity.this, "Gagal menyimpan preferensi (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                Toast.makeText(SmartRecommendationActivity.this, "Koneksi gagal: " + t.getMessage(), Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void runScoring() {
        pbLoading.setVisibility(View.VISIBLE);
        tvStatus.setText("Menghitung skor kecocokan kost...");
        kostService.scoreRecommendations(buildCriteriaPayload(false)).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                    tvStatus.setText("Gagal memuat rekomendasi (" + response.code() + ").");
                    return;
                }
                JsonArray arr = response.body().getAsJsonArray("data");
                containerResults.removeAllViews();
                if (arr == null || arr.size() == 0) {
                    tvStatus.setText("Belum ada kost yang cocok dengan kriteria ini. Coba longgarkan tipe atau budget.");
                    return;
                }
                tvStatus.setText("Menampilkan " + arr.size() + " rekomendasi kost terbaik untukmu");
                for (int i = 0; i < arr.size(); i++) {
                    if (arr.get(i).isJsonObject()) {
                        containerResults.addView(buildResultCard(arr.get(i).getAsJsonObject(), i + 1));
                    }
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                tvStatus.setText("Koneksi bermasalah. Tarik ke bawah untuk coba lagi.");
            }
        });
    }

    private View buildResultCard(JsonObject item, int rank) {
        float d = getResources().getDisplayMetrics().density;
        int pad = (int) (14 * d);

        MaterialCardView card = new MaterialCardView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) (14 * d);
        card.setLayoutParams(lp);
        card.setRadius(18 * d);
        card.setCardElevation(0f);
        card.setStrokeWidth((int) d);
        card.setStrokeColor(ContextCompat.getColor(this, R.color.border));
        card.setCardBackgroundColor(ContextCompat.getColor(this, R.color.surface));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding((int) (16 * d), (int) (16 * d), (int) (16 * d), (int) (16 * d));

        String kostId = getStr(item, "id", "");
        String name = getStr(item, "nama_kost", getStr(item, "name", "Kost #" + kostId));
        String address = getStr(item, "alamat", getStr(item, "address", "Pekanbaru"));
        String gender = getStr(item, "tipe_kost", getStr(item, "gender_type", "CAMPUR"));
        double price = getDouble(item, "harga", getDouble(item, "price_min", 0));
        double score = getDouble(item, "match_score", 0);
        double distKm = getDouble(item, "campus_distance_km", -1);

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(android.view.Gravity.CENTER_VERTICAL);

        TextView tvRank = new TextView(this);
        tvRank.setText("#" + rank);
        tvRank.setTextColor(ContextCompat.getColor(this, R.color.accent_gold_ink));
        tvRank.setTextSize(12f);
        tvRank.setTypeface(null, Typeface.BOLD);
        tvRank.setBackgroundResource(R.drawable.bg_badge_gold);
        tvRank.setPadding((int) (9 * d), (int) (4 * d), (int) (9 * d), (int) (4 * d));
        header.addView(tvRank);

        TextView tvRankTitle = new TextView(this);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        titleLp.setMarginStart((int) (10 * d));
        titleLp.setMarginEnd((int) (8 * d));
        tvRankTitle.setLayoutParams(titleLp);
        tvRankTitle.setText(name);
        tvRankTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvRankTitle.setTextSize(15f);
        tvRankTitle.setTypeface(null, Typeface.BOLD);

        TextView tvScore = new TextView(this);
        tvScore.setText(String.format(Locale.US, "%.0f%% Cocok", score));
        tvScore.setTextColor(ContextCompat.getColor(this, score >= 75 ? R.color.status_tersedia : R.color.primary));
        tvScore.setTextSize(12f);
        tvScore.setTypeface(null, Typeface.BOLD);
        tvScore.setBackgroundResource(score >= 75 ? R.drawable.bg_badge_tersedia : R.drawable.bg_badge_maroon_soft);
        tvScore.setPadding((int) (10 * d), (int) (5 * d), (int) (10 * d), (int) (5 * d));
        header.addView(tvRankTitle);
        header.addView(tvScore);
        root.addView(header);

        // Score visual progress bar
        android.widget.ProgressBar scoreBar = new android.widget.ProgressBar(
                this, null, android.R.attr.progressBarStyleHorizontal);
        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) (6 * d));
        barLp.topMargin = (int) (10 * d);
        scoreBar.setLayoutParams(barLp);
        scoreBar.setMax(100);
        scoreBar.setProgress((int) Math.max(0, Math.min(100, Math.round(score))));
        scoreBar.setProgressTintList(android.content.res.ColorStateList.valueOf(
                ContextCompat.getColor(this, score >= 75 ? R.color.status_tersedia : R.color.primary)));
        scoreBar.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(
                ContextCompat.getColor(this, R.color.surface_variant)));
        root.addView(scoreBar);

        TextView tvPrice = new TextView(this);
        String meta = FormatUtil.formatRupiah(Math.round(price)) + " / bln  •  " + gender;
        if (distKm >= 0) {
            meta += String.format(Locale.US, "  •  %.1f km ke kampus", distKm);
        }
        tvPrice.setText(meta);
        tvPrice.setTextColor(ContextCompat.getColor(this, R.color.primary));
        tvPrice.setTextSize(13f);
        tvPrice.setTypeface(null, Typeface.BOLD);
        tvPrice.setPadding(0, (int) (10 * d), 0, 0);
        root.addView(tvPrice);

        TextView tvAddr = new TextView(this);
        tvAddr.setText(address);
        tvAddr.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tvAddr.setTextSize(12f);
        tvAddr.setPadding(0, (int) (4 * d), 0, 0);
        root.addView(tvAddr);

        if (item.has("match_reasons") && item.get("match_reasons").isJsonArray()) {
            StringBuilder sb = new StringBuilder();
            for (JsonElement el : item.getAsJsonArray("match_reasons")) {
                if (el.isJsonNull()) continue;
                if (sb.length() > 0) sb.append("  •  ");
                sb.append(el.getAsString());
            }
            if (sb.length() > 0) {
                TextView tvReasons = new TextView(this);
                tvReasons.setText(sb.toString());
                tvReasons.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
                tvReasons.setTextSize(12f);
                tvReasons.setBackgroundResource(R.drawable.bg_kpi_tile);
                LinearLayout.LayoutParams rLp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                rLp.topMargin = (int) (10 * d);
                tvReasons.setLayoutParams(rLp);
                tvReasons.setPadding((int) (10 * d), (int) (8 * d), (int) (10 * d), (int) (8 * d));
                root.addView(tvReasons);
            }
        }

        MaterialButton btnOpen = new MaterialButton(this, null,
                com.google.android.material.R.attr.materialButtonOutlinedStyle);
        LinearLayout.LayoutParams btnLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, (int) (42 * d));
        btnLp.topMargin = (int) (12 * d);
        btnOpen.setLayoutParams(btnLp);
        btnOpen.setText("Lihat Detail Kost");
        btnOpen.setAllCaps(false);
        btnOpen.setTextSize(12f);
        btnOpen.setCornerRadius((int) (12 * d));
        btnOpen.setTextColor(ContextCompat.getColor(this, R.color.primary));
        btnOpen.setStrokeColorResource(R.color.border_input);
        View.OnClickListener openClick = v -> {
            if (!kostId.isEmpty()) {
                Intent i = new Intent(SmartRecommendationActivity.this, DetailKostActivity.class);
                i.putExtra("kost_id", kostId);
                startActivity(i);
            }
        };
        btnOpen.setOnClickListener(openClick);
        card.setOnClickListener(openClick);
        root.addView(btnOpen);
        card.addView(root);
        return card;
    }

    private static String getStr(JsonObject o, String k, String fb) {
        return o != null && o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsString() : fb;
    }

    private static long getLong(JsonObject o, String k, long fb) {
        return o != null && o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsLong() : fb;
    }

    private static double getDouble(JsonObject o, String k, double fb) {
        return o != null && o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsDouble() : fb;
    }
}
