package com.carikostkita.ui.utility;

import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.widget.NestedScrollView;
import com.carikostkita.R;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.KostDto;
import com.carikostkita.data.remote.dto.KostListResponse;
import com.carikostkita.data.remote.dto.LivingCostCalculatorRequest;
import com.carikostkita.util.FormatUtil;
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

/** Fitur E (Iqbal): Kalkulator Biaya Hidup Kost dengan UX terpandu dan ringkasan proporsi biaya. */
public class LivingCostCalculatorActivity extends AppCompatActivity {

    public static final String EXTRA_KOST_ID = "extra_kost_id";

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
    private static final String[] TRANSPORT_SHORT_LABELS = {"Trans Metro", "Motor", "Ojek Online", "Jalan Kaki"};

    private NestedScrollView scrollCalc;
    private MaterialButton btnModeKost;
    private MaterialButton btnModeManual;
    private TextView tvModeHint;

    private View layoutKostPanel;
    private MaterialCardView cardSelectKost;
    private TextView tvSelectedKostName;
    private TextView tvSelectedKostMeta;
    private View layoutKostFeesBox;
    private TextView tvKostFees;

    private View layoutManualInputs;
    private EditText etManualRent;
    private EditText etManualUtility;
    private EditText etManualDistance;

    private MaterialCardView cardSelectCampus;
    private TextView tvSelectedCampus;

    private MaterialCardView cardTransportTmp;
    private MaterialCardView cardTransportMotor;
    private MaterialCardView cardTransportOjol;
    private MaterialCardView cardTransportWalk;
    private ImageView ivTransportTmp;
    private ImageView ivTransportMotor;
    private ImageView ivTransportOjol;
    private ImageView ivTransportWalk;
    private TextView tvTransportTmpTitle;
    private TextView tvTransportMotorTitle;
    private TextView tvTransportOjolTitle;
    private TextView tvTransportWalkTitle;
    private TextView tvTransportTmpSub;
    private TextView tvTransportMotorSub;
    private TextView tvTransportOjolSub;
    private TextView tvTransportWalkSub;

    private View cardNearestTmp;
    private TextView tvNearestTmp;

    private MaterialButton btnDays16;
    private MaterialButton btnDays22;
    private MaterialButton btnDays26;
    private EditText etDays;

    private MaterialButton btnPresetHemat;
    private MaterialButton btnPresetStandar;
    private MaterialButton btnPresetNyaman;
    private EditText etExtraBudget;
    private MaterialButton btnSubmit;

    private View cardResult;
    private TextView tvResultModeBadge;
    private MaterialButton btnHorizon1;
    private MaterialButton btnHorizon6;
    private MaterialButton btnHorizon12;
    private TextView tvTotalMonthly;
    private TextView tvHorizonCaption;
    private View barSegRent;
    private View barSegUtil;
    private View barSegTransport;
    private View barSegExtra;
    private TextView tvResRent;
    private TextView tvResRentPct;
    private TextView tvResUtil;
    private TextView tvResUtilPct;
    private TextView tvResTransport;
    private TextView tvResTransportPct;
    private TextView tvResExtra;
    private TextView tvResExtraPct;
    private TextView tvResFirstMonth;
    private TextView tvResTmpInfo;
    private TextView tvResRouteNote;

    private final List<KostDto> loadedKosts = new ArrayList<>();
    private int selectedKostIndex = -1;
    private String requestedKostId = null;
    private boolean isManualMode = false;
    private int selectedCampusIndex = 0;
    private int selectedTransportIndex = 0;
    private int horizonMonths = 1;
    private String nearestTmpInfo = null;
    private boolean isUpdatingText = false;

    private long lastRentMonthly = 850000;
    private long lastUtilMonthly = 200000;
    private long lastTransportMonthly = 176000;
    private long lastExtraMonthly = 650000;
    private long lastOneTimeTotal = 0;
    private String lastModeBadge = "Simulasi Mandiri";
    private String lastRouteNote = "";

    private final Handler autoCalcHandler = new Handler(Looper.getMainLooper());
    private final Runnable autoCalcRunnable = () -> calculateNow(false);

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_living_cost_calculator);

        requestedKostId = getIntent().getStringExtra(EXTRA_KOST_ID);

        ImageButton btnBack = findViewById(R.id.btn_calc_back);
        if (btnBack != null) btnBack.setOnClickListener(v -> finish());

        bindViews();
        setupListeners();

        // Tampilkan simulasi default seketika agar kartu hasil langsung informatif
        setMode(false, false);
        updateCampusLabel();
        updateTransportSelectionUi();
        updateDayChipStates();
        updateBudgetPresetStates();
        updateHorizonButtonsUi();
        calculateManual(false);

        loadPublicKosts();
    }

    @Override
    protected void onDestroy() {
        autoCalcHandler.removeCallbacks(autoCalcRunnable);
        super.onDestroy();
    }

    private void bindViews() {
        scrollCalc = findViewById(R.id.scroll_calc);
        btnModeKost = findViewById(R.id.btn_mode_kost);
        btnModeManual = findViewById(R.id.btn_mode_manual);
        tvModeHint = findViewById(R.id.tv_mode_hint);

        layoutKostPanel = findViewById(R.id.layout_calc_kost_panel);
        cardSelectKost = findViewById(R.id.card_calc_select_kost);
        tvSelectedKostName = findViewById(R.id.tv_selected_kost_name);
        tvSelectedKostMeta = findViewById(R.id.tv_selected_kost_meta);
        layoutKostFeesBox = findViewById(R.id.layout_calc_kost_fees_box);
        tvKostFees = findViewById(R.id.tv_calc_kost_fees);

        layoutManualInputs = findViewById(R.id.layout_calc_manual_inputs);
        etManualRent = findViewById(R.id.et_calc_manual_rent);
        etManualUtility = findViewById(R.id.et_calc_manual_utility);
        etManualDistance = findViewById(R.id.et_calc_manual_distance);

        cardSelectCampus = findViewById(R.id.card_calc_select_campus);
        tvSelectedCampus = findViewById(R.id.tv_selected_campus);

        cardTransportTmp = findViewById(R.id.card_transport_tmp);
        cardTransportMotor = findViewById(R.id.card_transport_motor);
        cardTransportOjol = findViewById(R.id.card_transport_ojol);
        cardTransportWalk = findViewById(R.id.card_transport_walk);
        ivTransportTmp = findViewById(R.id.iv_transport_tmp);
        ivTransportMotor = findViewById(R.id.iv_transport_motor);
        ivTransportOjol = findViewById(R.id.iv_transport_ojol);
        ivTransportWalk = findViewById(R.id.iv_transport_walk);
        tvTransportTmpTitle = findViewById(R.id.tv_transport_tmp_title);
        tvTransportMotorTitle = findViewById(R.id.tv_transport_motor_title);
        tvTransportOjolTitle = findViewById(R.id.tv_transport_ojol_title);
        tvTransportWalkTitle = findViewById(R.id.tv_transport_walk_title);
        tvTransportTmpSub = findViewById(R.id.tv_transport_tmp_sub);
        tvTransportMotorSub = findViewById(R.id.tv_transport_motor_sub);
        tvTransportOjolSub = findViewById(R.id.tv_transport_ojol_sub);
        tvTransportWalkSub = findViewById(R.id.tv_transport_walk_sub);

        cardNearestTmp = findViewById(R.id.card_nearest_tmp);
        tvNearestTmp = findViewById(R.id.tv_nearest_tmp);

        btnDays16 = findViewById(R.id.btn_days_16);
        btnDays22 = findViewById(R.id.btn_days_22);
        btnDays26 = findViewById(R.id.btn_days_26);
        etDays = findViewById(R.id.et_calc_days);

        btnPresetHemat = findViewById(R.id.btn_preset_hemat);
        btnPresetStandar = findViewById(R.id.btn_preset_standar);
        btnPresetNyaman = findViewById(R.id.btn_preset_nyaman);
        etExtraBudget = findViewById(R.id.et_calc_extra_budget);
        btnSubmit = findViewById(R.id.btn_calc_submit);

        cardResult = findViewById(R.id.card_calc_result);
        tvResultModeBadge = findViewById(R.id.tv_result_mode_badge);
        btnHorizon1 = findViewById(R.id.btn_horizon_1);
        btnHorizon6 = findViewById(R.id.btn_horizon_6);
        btnHorizon12 = findViewById(R.id.btn_horizon_12);
        tvTotalMonthly = findViewById(R.id.tv_calc_total_monthly);
        tvHorizonCaption = findViewById(R.id.tv_calc_horizon_caption);
        barSegRent = findViewById(R.id.bar_seg_rent);
        barSegUtil = findViewById(R.id.bar_seg_util);
        barSegTransport = findViewById(R.id.bar_seg_transport);
        barSegExtra = findViewById(R.id.bar_seg_extra);
        tvResRent = findViewById(R.id.tv_res_rent);
        tvResRentPct = findViewById(R.id.tv_res_rent_pct);
        tvResUtil = findViewById(R.id.tv_res_util);
        tvResUtilPct = findViewById(R.id.tv_res_util_pct);
        tvResTransport = findViewById(R.id.tv_res_transport);
        tvResTransportPct = findViewById(R.id.tv_res_transport_pct);
        tvResExtra = findViewById(R.id.tv_res_extra);
        tvResExtraPct = findViewById(R.id.tv_res_extra_pct);
        tvResFirstMonth = findViewById(R.id.tv_res_first_month);
        tvResTmpInfo = findViewById(R.id.tv_res_tmp_info);
        tvResRouteNote = findViewById(R.id.tv_res_route_note);
    }

    private void setupListeners() {
        btnModeKost.setOnClickListener(v -> {
            setMode(false, true);
        });
        btnModeManual.setOnClickListener(v -> {
            setMode(true, true);
        });

        cardSelectKost.setOnClickListener(v -> showKostPickerDialog());
        cardSelectCampus.setOnClickListener(v -> showCampusPickerDialog());

        cardTransportTmp.setOnClickListener(v -> selectTransport(0));
        cardTransportMotor.setOnClickListener(v -> selectTransport(1));
        cardTransportOjol.setOnClickListener(v -> selectTransport(2));
        cardTransportWalk.setOnClickListener(v -> selectTransport(3));

        btnDays16.setOnClickListener(v -> setDaysValue(16));
        btnDays22.setOnClickListener(v -> setDaysValue(22));
        btnDays26.setOnClickListener(v -> setDaysValue(26));

        btnPresetHemat.setOnClickListener(v -> setBudgetValue("450000"));
        btnPresetStandar.setOnClickListener(v -> setBudgetValue("650000"));
        btnPresetNyaman.setOnClickListener(v -> setBudgetValue("1000000"));

        btnHorizon1.setOnClickListener(v -> setHorizonMonths(1));
        btnHorizon6.setOnClickListener(v -> setHorizonMonths(6));
        btnHorizon12.setOnClickListener(v -> setHorizonMonths(12));

        btnSubmit.setOnClickListener(v -> calculateNow(true));

        TextWatcher liveWatcher = new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                if (isUpdatingText) return;
                updateDayChipStates();
                updateBudgetPresetStates();
                scheduleAutoCalculate();
            }
        };
        etManualRent.addTextChangedListener(liveWatcher);
        etManualUtility.addTextChangedListener(liveWatcher);
        etManualDistance.addTextChangedListener(liveWatcher);
        etDays.addTextChangedListener(liveWatcher);
        etExtraBudget.addTextChangedListener(liveWatcher);
    }

    private void scheduleAutoCalculate() {
        autoCalcHandler.removeCallbacks(autoCalcRunnable);
        long delayMs = isManualMode ? 120L : 450L;
        autoCalcHandler.postDelayed(autoCalcRunnable, delayMs);
    }

    private void setMode(boolean manual, boolean recalculate) {
        isManualMode = manual;
        int primaryColor = ContextCompat.getColor(this, R.color.primary);
        int onPrimaryColor = ContextCompat.getColor(this, R.color.on_primary);
        int secondaryText = ContextCompat.getColor(this, R.color.text_secondary);

        btnModeKost.setBackgroundTintList(ColorStateList.valueOf(manual ? Color.TRANSPARENT : primaryColor));
        btnModeKost.setTextColor(manual ? secondaryText : onPrimaryColor);

        btnModeManual.setBackgroundTintList(ColorStateList.valueOf(manual ? primaryColor : Color.TRANSPARENT));
        btnModeManual.setTextColor(manual ? onPrimaryColor : secondaryText);

        layoutKostPanel.setVisibility(manual ? View.GONE : View.VISIBLE);
        layoutManualInputs.setVisibility(manual ? View.VISIBLE : View.GONE);
        tvModeHint.setText(manual
                ? "Isi harga sewa, listrik & jarak sesuka hati. Berfungsi instan bahkan saat offline."
                : "Mengambil harga sewa asli, biaya utilitas pemilik & jarak ke kampus otomatis.");

        updateNearestTmpViews();

        if (recalculate) {
            calculateNow(false);
        }
    }

    private void setDaysValue(int days) {
        isUpdatingText = true;
        etDays.setText(String.valueOf(days));
        etDays.setSelection(etDays.getText().length());
        isUpdatingText = false;
        updateDayChipStates();
        calculateNow(false);
    }

    private void setBudgetValue(String rawValue) {
        isUpdatingText = true;
        etExtraBudget.setText(rawValue);
        etExtraBudget.setSelection(etExtraBudget.getText().length());
        isUpdatingText = false;
        updateBudgetPresetStates();
        calculateNow(false);
    }

    private void selectTransport(int index) {
        selectedTransportIndex = index;
        updateTransportSelectionUi();
        updateNearestTmpViews();
        calculateNow(false);
    }

    private void setHorizonMonths(int months) {
        horizonMonths = months;
        updateHorizonButtonsUi();
        renderResultCard();
    }

    private void updateDayChipStates() {
        int current = parseIntSafe(etDays.getText().toString(), -1, 0, 31);
        stylePillButton(btnDays16, current == 16);
        stylePillButton(btnDays22, current == 22);
        stylePillButton(btnDays26, current == 26);
    }

    private void updateBudgetPresetStates() {
        long current = Math.round(parseDoubleSafe(etExtraBudget.getText().toString(), -1));
        stylePillButton(btnPresetHemat, current == 450000L);
        stylePillButton(btnPresetStandar, current == 650000L);
        stylePillButton(btnPresetNyaman, current == 1000000L);
    }

    private void stylePillButton(MaterialButton button, boolean active) {
        int primary = ContextCompat.getColor(this, R.color.primary);
        int onPrimary = ContextCompat.getColor(this, R.color.on_primary);
        int surfaceVar = ContextCompat.getColor(this, R.color.surface_variant);
        int textPrimary = ContextCompat.getColor(this, R.color.text_primary);
        int border = ContextCompat.getColor(this, R.color.border);

        button.setBackgroundTintList(ColorStateList.valueOf(active ? primary : surfaceVar));
        button.setTextColor(active ? onPrimary : textPrimary);
        button.setStrokeWidth(active ? 0 : dp(1));
        button.setStrokeColor(ColorStateList.valueOf(active ? primary : border));
    }

    private void updateHorizonButtonsUi() {
        styleHorizonBtn(btnHorizon1, horizonMonths == 1);
        styleHorizonBtn(btnHorizon6, horizonMonths == 6);
        styleHorizonBtn(btnHorizon12, horizonMonths == 12);
    }

    private void styleHorizonBtn(MaterialButton btn, boolean active) {
        int gold = Color.parseColor("#E8C589");
        int darkText = Color.parseColor("#290406");
        int lightText = Color.parseColor("#EEEAD7");
        btn.setBackgroundTintList(ColorStateList.valueOf(active ? gold : Color.TRANSPARENT));
        btn.setTextColor(active ? darkText : lightText);
    }

    private void updateTransportSelectionUi() {
        styleTransportCard(cardTransportTmp, ivTransportTmp, tvTransportTmpTitle, tvTransportTmpSub, selectedTransportIndex == 0);
        styleTransportCard(cardTransportMotor, ivTransportMotor, tvTransportMotorTitle, tvTransportMotorSub, selectedTransportIndex == 1);
        styleTransportCard(cardTransportOjol, ivTransportOjol, tvTransportOjolTitle, tvTransportOjolSub, selectedTransportIndex == 2);
        styleTransportCard(cardTransportWalk, ivTransportWalk, tvTransportWalkTitle, tvTransportWalkSub, selectedTransportIndex == 3);
    }

    private void styleTransportCard(
            MaterialCardView card, ImageView icon, TextView title, TextView sub, boolean active) {
        int primary = ContextCompat.getColor(this, R.color.primary);
        int primarySoft = ContextCompat.getColor(this, R.color.primary_soft);
        int surfaceVar = ContextCompat.getColor(this, R.color.surface_variant);
        int border = ContextCompat.getColor(this, R.color.border);
        int textPrimary = ContextCompat.getColor(this, R.color.text_primary);
        int textSecondary = ContextCompat.getColor(this, R.color.text_secondary);
        int textMuted = ContextCompat.getColor(this, R.color.text_muted);

        card.setCardBackgroundColor(active ? primarySoft : surfaceVar);
        card.setStrokeColor(active ? primary : border);
        card.setStrokeWidth(active ? dp(2) : dp(1));
        icon.setColorFilter(active ? primary : textSecondary);
        title.setTextColor(active ? primary : textPrimary);
        sub.setTextColor(active ? textSecondary : textMuted);
    }

    private void updateCampusLabel() {
        tvSelectedCampus.setText(CAMPUS_LABELS[selectedCampusIndex]);
    }

    private void showCampusPickerDialog() {
        new AlertDialog.Builder(this)
                .setTitle("Pilih Kampus Tujuan")
                .setSingleChoiceItems(CAMPUS_LABELS, selectedCampusIndex, (dialog, which) -> {
                    selectedCampusIndex = which;
                    updateCampusLabel();
                    dialog.dismiss();
                    calculateNow(false);
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showKostPickerDialog() {
        if (loadedKosts.isEmpty()) {
            Toast.makeText(this, "Daftar kost belum tersedia, menggunakan Simulasi Mandiri.", Toast.LENGTH_SHORT).show();
            setMode(true, true);
            return;
        }

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(16);
        container.setPadding(pad, dp(10), pad, dp(4));

        EditText etSearch = new EditText(this);
        etSearch.setHint("Cari nama kost atau kecamatan...");
        etSearch.setSingleLine(true);
        etSearch.setPadding(dp(12), dp(10), dp(12), dp(10));
        etSearch.setBackgroundColor(ContextCompat.getColor(this, R.color.surface_variant));
        container.addView(etSearch);

        ListView listView = new ListView(this);
        LinearLayout.LayoutParams lvParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(320));
        lvParams.topMargin = dp(8);
        listView.setLayoutParams(lvParams);
        container.addView(listView);

        List<KostDto> filtered = new ArrayList<>(loadedKosts);
        ArrayAdapter<KostDto> adapter = new ArrayAdapter<KostDto>(
                this, android.R.layout.simple_list_item_2, android.R.id.text1, filtered) {
            @NonNull
            @Override
            public View getView(int position, @Nullable View convertView, @NonNull ViewGroup parent) {
                View row = super.getView(position, convertView, parent);
                KostDto item = getItem(position);
                TextView t1 = row.findViewById(android.R.id.text1);
                TextView t2 = row.findViewById(android.R.id.text2);
                if (item != null) {
                    String title = item.namaKost != null ? item.namaKost : ("Kost #" + item.id);
                    String price = item.harga != null && item.harga > 0
                            ? FormatUtil.formatRupiah(Math.round(item.harga)) + "/bln"
                            : "Harga hubungi pemilik";
                    String area = item.kecamatan != null && !item.kecamatan.trim().isEmpty()
                            ? item.kecamatan
                            : (item.alamat != null ? item.alamat : "Pekanbaru");
                    t1.setText(title);
                    t1.setTextColor(ContextCompat.getColor(LivingCostCalculatorActivity.this, R.color.text_primary));
                    t2.setText(price + " • " + area);
                    t2.setTextColor(ContextCompat.getColor(LivingCostCalculatorActivity.this, R.color.text_secondary));
                }
                return row;
            }
        };
        listView.setAdapter(adapter);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Pilih Kost untuk Disimulasikan")
                .setView(container)
                .setNeutralButton("Simulasi Mandiri", (d, w) -> setMode(true, true))
                .setNegativeButton("Tutup", null)
                .create();

        etSearch.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(Editable s) {
                String q = s.toString().trim().toLowerCase(Locale.ROOT);
                filtered.clear();
                for (KostDto k : loadedKosts) {
                    String hay = ((k.namaKost != null ? k.namaKost : "") + " "
                            + (k.kecamatan != null ? k.kecamatan : "") + " "
                            + (k.alamat != null ? k.alamat : "")).toLowerCase(Locale.ROOT);
                    if (q.isEmpty() || hay.contains(q)) {
                        filtered.add(k);
                    }
                }
                adapter.notifyDataSetChanged();
            }
        });

        listView.setOnItemClickListener((parent, view, position, id) -> {
            KostDto picked = filtered.get(position);
            int actualIdx = loadedKosts.indexOf(picked);
            if (actualIdx >= 0) {
                selectKostAt(actualIdx);
            }
            dialog.dismiss();
        });

        dialog.show();
    }

    private void loadPublicKosts() {
        SupabaseClient.getInstance()
                .createKostService()
                .listPublicKosts(null, null, null, null, null, null, null, null, null, "TERBARU", 1, 50)
                .enqueue(new Callback<KostListResponse>() {
                    @Override
                    public void onResponse(Call<KostListResponse> call, Response<KostListResponse> response) {
                        if (isFinishing()) return;
                        if (!response.isSuccessful() || response.body() == null || response.body().data == null) {
                            tvSelectedKostName.setText("Daftar kost belum termuat");
                            tvSelectedKostMeta.setText("Beralih ke Simulasi Mandiri agar tetap bisa menghitung.");
                            setMode(true, true);
                            return;
                        }
                        loadedKosts.clear();
                        int preselectIdx = 0;
                        for (KostDto dto : response.body().data) {
                            if (dto == null || dto.id == null) continue;
                            if (requestedKostId != null && requestedKostId.equals(dto.id)) {
                                preselectIdx = loadedKosts.size();
                            }
                            loadedKosts.add(dto);
                        }
                        if (loadedKosts.isEmpty()) {
                            tvSelectedKostName.setText("Belum ada kost tersedia");
                            tvSelectedKostMeta.setText("Gunakan Simulasi Mandiri untuk menghitung manual.");
                            setMode(true, true);
                            return;
                        }
                        selectKostAt(preselectIdx);
                    }

                    @Override
                    public void onFailure(Call<KostListResponse> call, Throwable t) {
                        if (isFinishing()) return;
                        tvSelectedKostName.setText("Mode offline aktif");
                        tvSelectedKostMeta.setText("Tidak dapat memuat daftar kost. Pakai Simulasi Mandiri.");
                        setMode(true, true);
                    }
                });
    }

    private void selectKostAt(int index) {
        if (index < 0 || index >= loadedKosts.size()) return;
        selectedKostIndex = index;
        KostDto selected = loadedKosts.get(index);
        String title = selected.namaKost != null ? selected.namaKost : ("Kost #" + selected.id);
        String price = selected.harga != null && selected.harga > 0
                ? FormatUtil.formatRupiah(Math.round(selected.harga)) + "/bln"
                : "Harga sewa belum dicantumkan";
        String area = selected.kecamatan != null && !selected.kecamatan.trim().isEmpty()
                ? selected.kecamatan
                : (selected.kota != null ? selected.kota : "Pekanbaru");

        tvSelectedKostName.setText(title);
        tvSelectedKostMeta.setText(area + " • " + price);

        loadSelectedKostFees(selected);
        loadNearestTmpStop(selected);
        calculateNow(false);
    }

    private void loadSelectedKostFees(KostDto kost) {
        if (kost == null || kost.id == null) return;
        long kostId;
        try {
            kostId = Long.parseLong(kost.id);
        } catch (NumberFormatException e) {
            return;
        }
        tvKostFees.setText("Memuat rincian utilitas dari pemilik...");
        layoutKostFeesBox.setVisibility(View.VISIBLE);

        SupabaseClient.getInstance()
                .createUtilityService()
                .listPublicKostFees(kostId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        if (!response.isSuccessful() || response.body() == null) {
                            tvKostFees.setText("Tidak ada biaya utilitas terpisah dari pemilik.");
                            return;
                        }
                        JsonArray arr = response.body().has("data") && response.body().get("data").isJsonArray()
                                ? response.body().getAsJsonArray("data") : null;
                        if (arr == null || arr.size() == 0) {
                            tvKostFees.setText("Listrik/air mengikuti ketentuan pemilik (belum ada item terpisah).");
                            return;
                        }
                        StringBuilder sb = new StringBuilder();
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            JsonObject f = el.getAsJsonObject();
                            String name = f.has("name") && !f.get("name").isJsonNull() ? f.get("name").getAsString() : "Biaya";
                            String btype = f.has("billing_type") && !f.get("billing_type").isJsonNull() ? f.get("billing_type").getAsString() : "";
                            double amt = f.has("amount") && !f.get("amount").isJsonNull() ? f.get("amount").getAsDouble() : 0;
                            if (sb.length() > 0) sb.append("\n");
                            sb.append("• ").append(name).append(": ");
                            if ("INCLUDED".equalsIgnoreCase(btype)) {
                                sb.append("Termasuk sewa");
                            } else {
                                sb.append(FormatUtil.formatRupiah(Math.round(amt)));
                            }
                        }
                        tvKostFees.setText(sb.toString());
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) {
                            tvKostFees.setText("Gagal memuat komponen utilitas (estimasi total tetap berjalan).");
                        }
                    }
                });
    }

    /** Sinergi Fitur E + Fitur J: muat Halte Trans Metro Pekanbaru terdekat untuk kost terpilih. */
    private void loadNearestTmpStop(KostDto kost) {
        nearestTmpInfo = null;
        updateNearestTmpViews();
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
                        updateNearestTmpViews();
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        // Opsional, abaikan diam-diam
                    }
                });
    }

    private void updateNearestTmpViews() {
        boolean showTmp = !isManualMode && selectedTransportIndex == 0 && nearestTmpInfo != null;
        cardNearestTmp.setVisibility(showTmp ? View.VISIBLE : View.GONE);
        tvResTmpInfo.setVisibility(showTmp ? View.VISIBLE : View.GONE);
        if (showTmp) {
            tvNearestTmp.setText("Halte TMP Terdekat: " + nearestTmpInfo);
            tvResTmpInfo.setText("Halte Trans Metro terdekat: " + nearestTmpInfo);
        }
    }

    private void calculateNow(boolean userClickedSubmit) {
        if (isManualMode || selectedKostIndex < 0 || selectedKostIndex >= loadedKosts.size()) {
            calculateManual(userClickedSubmit);
            return;
        }

        KostDto selected = loadedKosts.get(selectedKostIndex);
        long kostId;
        try {
            kostId = Long.parseLong(selected.id);
        } catch (NumberFormatException e) {
            calculateManual(userClickedSubmit);
            return;
        }

        String campusCode = CAMPUS_CODES[selectedCampusIndex];
        String transportMode = TRANSPORT_MODES[selectedTransportIndex];
        int days = parseIntSafe(etDays.getText().toString(), 22, 0, 31);
        double extraBudget = parseDoubleSafe(etExtraBudget.getText().toString(), 650000);

        if (userClickedSubmit) {
            btnSubmit.setEnabled(false);
            btnSubmit.setText("Menghitung...");
        }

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
                        btnSubmit.setText("Hitung & Tampilkan Rincian");

                        if (!response.isSuccessful() || response.body() == null
                                || !response.body().has("data")
                                || !response.body().get("data").isJsonObject()) {
                            if (userClickedSubmit) {
                                Toast.makeText(LivingCostCalculatorActivity.this,
                                        "Gagal menghitung dari server, coba lagi.", Toast.LENGTH_SHORT).show();
                            }
                            return;
                        }
                        JsonObject d = response.body().getAsJsonObject("data");
                        lastRentMonthly = Math.round(getDouble(d, "base_rent"));
                        lastUtilMonthly = Math.round(getDouble(d, "mandatory_fees_total") + getDouble(d, "optional_fees_total"));
                        lastOneTimeTotal = Math.round(getDouble(d, "one_time_fees_total"));
                        lastTransportMonthly = Math.round(getDouble(d, "estimated_transport_monthly"));
                        lastExtraMonthly = Math.round(getDouble(d, "extra_monthly_budget"));

                        String distStr = d.has("campus_distance_km") && !d.get("campus_distance_km").isJsonNull()
                                ? String.format(Locale.US, "%.1f km", d.get("campus_distance_km").getAsDouble())
                                : "jarak otomatis";
                        String kostTitle = selected.namaKost != null ? selected.namaKost : ("Kost #" + selected.id);
                        lastModeBadge = "Kost Nyata • " + kostTitle;
                        lastRouteNote = "Rute ke " + campusCode + " (" + distStr + ") • "
                                + TRANSPORT_SHORT_LABELS[selectedTransportIndex] + " • " + days + " hari PP/bln";

                        renderResultCard();
                        if (userClickedSubmit) {
                            scrollToResultCard();
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnSubmit.setEnabled(true);
                        btnSubmit.setText("Hitung & Tampilkan Rincian");
                        if (userClickedSubmit) {
                            Toast.makeText(LivingCostCalculatorActivity.this,
                                    "Koneksi bermasalah. Gunakan Simulasi Mandiri untuk hitung offline.", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
    }

    private void calculateManual(boolean scrollAfter) {
        String campusCode = CAMPUS_CODES[selectedCampusIndex];
        String transportMode = TRANSPORT_MODES[selectedTransportIndex];
        int days = parseIntSafe(etDays.getText().toString(), 22, 0, 31);
        double extraBudget = parseDoubleSafe(etExtraBudget.getText().toString(), 650000);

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

        lastRentMonthly = Math.round(rent);
        lastUtilMonthly = Math.round(util);
        lastTransportMonthly = Math.round(transport);
        lastExtraMonthly = Math.round(extraBudget);
        lastOneTimeTotal = 0;
        lastModeBadge = "Simulasi Mandiri";
        lastRouteNote = "Rute ke " + campusCode + " (" + String.format(Locale.US, "%.1f km", distKm) + ") • "
                + TRANSPORT_SHORT_LABELS[selectedTransportIndex] + " • " + days + " hari PP/bln";

        renderResultCard();
        if (scrollAfter) {
            scrollToResultCard();
        }
    }

    private void renderResultCard() {
        long rent = lastRentMonthly * horizonMonths;
        long util = lastUtilMonthly * horizonMonths;
        long transport = lastTransportMonthly * horizonMonths;
        long extra = lastExtraMonthly * horizonMonths;
        long recurringTotal = rent + util + transport + extra;

        tvResultModeBadge.setText(lastModeBadge);
        tvTotalMonthly.setText(FormatUtil.formatRupiah(recurringTotal));
        tvHorizonCaption.setText(horizonMonths == 1
                ? "Estimasi pengeluaran per 1 bulan"
                : "Estimasi kumulatif untuk " + horizonMonths + " bulan");

        tvResRent.setText(FormatUtil.formatRupiah(rent));
        tvResUtil.setText(FormatUtil.formatRupiah(util));
        tvResTransport.setText(FormatUtil.formatRupiah(transport));
        tvResExtra.setText(FormatUtil.formatRupiah(extra));

        long safeTotal = Math.max(1L, recurringTotal);
        int rentPct = (int) Math.round((rent * 100.0) / safeTotal);
        int utilPct = (int) Math.round((util * 100.0) / safeTotal);
        int transPct = (int) Math.round((transport * 100.0) / safeTotal);
        int extraPct = (int) Math.round((extra * 100.0) / safeTotal);

        tvResRentPct.setText(rentPct + "%");
        tvResUtilPct.setText(utilPct + "%");
        tvResTransportPct.setText(transPct + "%");
        tvResExtraPct.setText(extraPct + "%");

        setSegmentWeight(barSegRent, rent);
        setSegmentWeight(barSegUtil, util);
        setSegmentWeight(barSegTransport, transport);
        setSegmentWeight(barSegExtra, extra);

        if (lastOneTimeTotal > 0) {
            long monthlySum = lastRentMonthly + lastUtilMonthly + lastTransportMonthly + lastExtraMonthly;
            tvResFirstMonth.setVisibility(View.VISIBLE);
            tvResFirstMonth.setText("Biaya awal sekali bayar: " + FormatUtil.formatRupiah(lastOneTimeTotal)
                    + " • Total bulan ke-1: " + FormatUtil.formatRupiah(monthlySum + lastOneTimeTotal));
        } else {
            tvResFirstMonth.setVisibility(View.GONE);
        }

        updateNearestTmpViews();
        tvResRouteNote.setText(lastRouteNote);
        cardResult.setVisibility(View.VISIBLE);
    }

    private void setSegmentWeight(View segment, long amount) {
        LinearLayout.LayoutParams params = (LinearLayout.LayoutParams) segment.getLayoutParams();
        if (amount <= 0) {
            segment.setVisibility(View.GONE);
            params.weight = 0f;
        } else {
            segment.setVisibility(View.VISIBLE);
            params.weight = (float) amount;
        }
        segment.setLayoutParams(params);
    }

    private void scrollToResultCard() {
        scrollCalc.post(() -> scrollCalc.smoothScrollTo(0, cardResult.getTop()));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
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
