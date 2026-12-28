package com.carikostkita.ui.booking;

import android.content.Intent;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.View;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiContractService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur B (v2.0): Manajemen E-Contract & Pengingat Jatuh Tempo untuk Mode Pemilik Android. */
public class OwnerContractListActivity extends AppCompatActivity {

    private FastApiContractService contractService;
    private SwipeRefreshLayout swipeRefresh;
    private ProgressBar pbLoading;
    private TextView tvEmpty;
    private LinearLayout containerItems;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_owner_contract_list);

        if (!AuthPrompt.require(this, "mengelola kontrak sewa digital")) {
            finish();
            return;
        }

        contractService = SupabaseClient.getInstance().createContractService();

        Toolbar toolbar = findViewById(R.id.toolbar_owner_contracts);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
            getSupportActionBar().setTitle("Kontrak Sewa (E-Contract)");
        }
        toolbar.setNavigationOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_owner_contracts);
        pbLoading = findViewById(R.id.pb_owner_contracts);
        tvEmpty = findViewById(R.id.tv_owner_contracts_empty);
        containerItems = findViewById(R.id.container_owner_contracts);

        MaterialButton btnFromBooking = findViewById(R.id.btn_owner_contracts_from_booking);
        MaterialButton btnReminders = findViewById(R.id.btn_owner_contracts_reminders);

        btnFromBooking.setOnClickListener(v -> {
            Intent i = new Intent(this, BookingListActivity.class);
            i.putExtra(BookingListActivity.EXTRA_SCOPE, "owner");
            startActivity(i);
        });
        btnReminders.setOnClickListener(v -> triggerReminders());
        swipeRefresh.setOnRefreshListener(this::loadContracts);
    }

    @Override
    protected void onResume() {
        super.onResume();
        loadContracts();
    }

    private void loadContracts() {
        pbLoading.setVisibility(View.VISIBLE);
        contractService.listContracts("owner", 50).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                    tvEmpty.setVisibility(View.VISIBLE);
                    tvEmpty.setText("Gagal memuat daftar kontrak (" + response.code() + ").");
                    return;
                }
                JsonArray arr = response.body().getAsJsonArray("data");
                containerItems.removeAllViews();
                if (arr == null || arr.size() == 0) {
                    tvEmpty.setVisibility(View.VISIBLE);
                    tvEmpty.setText("Belum ada E-Contract yang diterbitkan. Ketuk '+ Buat dari Booking' untuk menerbitkan kontrak dari booking yang disetujui.");
                    return;
                }
                tvEmpty.setVisibility(View.GONE);
                for (JsonElement el : arr) {
                    if (el.isJsonObject()) {
                        containerItems.addView(buildContractCard(el.getAsJsonObject()));
                    }
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                tvEmpty.setVisibility(View.VISIBLE);
                tvEmpty.setText("Koneksi bermasalah. Tarik ke bawah untuk coba lagi.");
            }
        });
    }

    private void triggerReminders() {
        pbLoading.setVisibility(View.VISIBLE);
        contractService.runDueReminders(new JsonObject()).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (response.isSuccessful() && response.body() != null) {
                    long sent = response.body().has("reminders_sent") && !response.body().get("reminders_sent").isJsonNull()
                            ? response.body().get("reminders_sent").getAsLong() : 0;
                    Toast.makeText(OwnerContractListActivity.this,
                            sent > 0 ? sent + " pengingat jatuh tempo dikirim ke penyewa."
                                    : "Tidak ada kontrak yang masuk jendela H-7/H-3 hari ini.",
                            Toast.LENGTH_LONG).show();
                    loadContracts();
                } else {
                    Toast.makeText(OwnerContractListActivity.this, "Gagal menjalankan pengingat (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                Toast.makeText(OwnerContractListActivity.this, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private View buildContractCard(JsonObject c) {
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

        long id = getLong(c, "id", -1);
        long bookingId = getLong(c, "booking_id", -1);
        String number = getStr(c, "contract_number", "CTR-" + id);
        String status = getStr(c, "status", "DRAFT");
        String kostName = getStr(c, "kost_name", "Kost");
        String roomName = getStr(c, "room_name", "Kamar");
        String tenantName = getStr(c, "tenant_name", "Penyewa");
        String startDate = getStr(c, "start_date", "-");
        String endDate = getStr(c, "end_date", "-");
        String dueStage = getStr(c, "due_stage", "");
        double price = getDouble(c, "monthly_price", 0);

        boolean hasPendingRenewal = false;
        if (c.has("renewals") && c.get("renewals").isJsonArray()) {
            for (JsonElement rel : c.getAsJsonArray("renewals")) {
                if (rel.isJsonObject() && "MENUNGGU_PEMILIK".equals(getStr(rel.getAsJsonObject(), "status", ""))) {
                    hasPendingRenewal = true;
                    break;
                }
            }
        }

        TextView tvNo = new TextView(this);
        tvNo.setText(number + "  •  " + status.replace('_', ' '));
        tvNo.setTextColor(ContextCompat.getColor(this, "AKTIF".equals(status) ? R.color.status_tersedia : R.color.primary));
        tvNo.setTextSize(12f);
        tvNo.setTypeface(null, Typeface.BOLD);
        root.addView(tvNo);

        TextView tvTitle = new TextView(this);
        tvTitle.setText(kostName + " (" + roomName + ")");
        tvTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvTitle.setTextSize(15f);
        tvTitle.setTypeface(null, Typeface.BOLD);
        tvTitle.setPadding(0, (int) (4 * d), 0, 0);
        root.addView(tvTitle);

        TextView tvMeta = new TextView(this);
        tvMeta.setText("Penyewa: " + tenantName + "\nPeriode: " + startDate + " s.d. " + endDate
                + "\nSewa/Bulan: " + FormatUtil.formatRupiah(Math.round(price)));
        tvMeta.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tvMeta.setTextSize(12f);
        tvMeta.setPadding(0, (int) (4 * d), 0, 0);
        root.addView(tvMeta);

        if (!dueStage.isEmpty() || hasPendingRenewal) {
            TextView tvAlert = new TextView(this);
            StringBuilder alert = new StringBuilder();
            if (!dueStage.isEmpty()) alert.append("Jatuh tempo ").append(dueStage);
            if (hasPendingRenewal) {
                if (alert.length() > 0) alert.append("  •  ");
                alert.append("Ada pengajuan perpanjangan/checkout menunggu keputusan");
            }
            tvAlert.setText(alert.toString());
            tvAlert.setTextColor(ContextCompat.getColor(this, R.color.primary));
            tvAlert.setTextSize(12f);
            tvAlert.setTypeface(null, Typeface.BOLD);
            tvAlert.setPadding(0, (int) (6 * d), 0, 0);
            root.addView(tvAlert);
        }

        card.setOnClickListener(v -> {
            Intent intent = new Intent(OwnerContractListActivity.this, ContractDetailActivity.class);
            intent.putExtra(ContractDetailActivity.EXTRA_CONTRACT_ID, id);
            intent.putExtra(ContractDetailActivity.EXTRA_BOOKING_ID, bookingId);
            intent.putExtra(ContractDetailActivity.EXTRA_SCOPE, "owner");
            startActivity(intent);
        });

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
