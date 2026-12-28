package com.carikostkita.ui.recommend;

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
import com.carikostkita.data.remote.FastApiKostService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.ui.detail.DetailKostActivity;
import com.carikostkita.util.AppDialogHelper;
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

/** Fitur C (v2.0): Halaman Daftar Waitlist Saya untuk memantau kost penuh. */
public class WaitlistActivity extends AppCompatActivity {

    private FastApiKostService kostService;
    private SwipeRefreshLayout swipeRefresh;
    private ProgressBar pbLoading;
    private View layoutEmpty;
    private TextView tvEmptyTitle;
    private TextView tvEmptyDesc;
    private LinearLayout containerItems;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_waitlist);

        if (!AuthPrompt.require(this, "melihat daftar tunggu kost")) {
            finish();
            return;
        }

        kostService = SupabaseClient.getInstance().createKostService();

        findViewById(R.id.btn_waitlist_back).setOnClickListener(v -> finish());
        findViewById(R.id.btn_waitlist_find_rec).setOnClickListener(v ->
                startActivity(new Intent(this, SmartRecommendationActivity.class)));

        swipeRefresh = findViewById(R.id.swipe_waitlist);
        pbLoading = findViewById(R.id.pb_waitlist);
        layoutEmpty = findViewById(R.id.layout_waitlist_empty);
        tvEmptyTitle = findViewById(R.id.tv_waitlist_empty_title);
        tvEmptyDesc = findViewById(R.id.tv_waitlist_empty_desc);
        containerItems = findViewById(R.id.container_waitlist_items);

        swipeRefresh.setOnRefreshListener(this::loadWaitlists);
        loadWaitlists();
    }

    private void loadWaitlists() {
        pbLoading.setVisibility(View.VISIBLE);
        kostService.listMyWaitlists().enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                    showEmpty("Gagal Memuat Waitlist", "Tarik ke bawah untuk mencoba lagi (" + response.code() + ").");
                    return;
                }
                JsonArray arr = response.body().getAsJsonArray("data");
                if (arr == null || arr.size() == 0) {
                    showEmpty("Belum Ada Daftar Tunggu",
                            "Saat menemukan kost berstatus PENUH, ketuk 'Kabari Jika Tersedia' agar otomatis mendapat notifikasi.");
                    return;
                }
                layoutEmpty.setVisibility(View.GONE);
                containerItems.removeAllViews();
                for (JsonElement el : arr) {
                    if (el.isJsonObject()) {
                        containerItems.addView(buildWaitlistCard(el.getAsJsonObject()));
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

    private View buildWaitlistCard(JsonObject row) {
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

        String kostId = getStr(row, "kost_id", "");
        String status = getStr(row, "status", "ACTIVE");
        String note = getStr(row, "note", "");
        JsonObject kost = row.has("kost") && row.get("kost").isJsonObject()
                ? row.getAsJsonObject("kost") : null;

        String kostName = kost != null
                ? getStr(kost, "nama_kost", getStr(kost, "name", "Kost #" + kostId))
                : "Kost #" + kostId;
        String address = kost != null ? getStr(kost, "alamat", getStr(kost, "address", "")) : "";
        double price = kost != null ? getDouble(kost, "harga", getDouble(kost, "price_min", 0)) : 0;

        TextView tvTitle = new TextView(this);
        tvTitle.setText(kostName);
        tvTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvTitle.setTextSize(15f);
        tvTitle.setTypeface(null, Typeface.BOLD);
        root.addView(tvTitle);

        if (price > 0) {
            TextView tvPrice = new TextView(this);
            tvPrice.setText(FormatUtil.formatRupiah(Math.round(price)) + " / bulan");
            tvPrice.setTextColor(ContextCompat.getColor(this, R.color.primary));
            tvPrice.setTextSize(13f);
            tvPrice.setTypeface(null, Typeface.BOLD);
            tvPrice.setPadding(0, (int) (4 * d), 0, 0);
            root.addView(tvPrice);
        }

        if (!address.isEmpty()) {
            TextView tvAddr = new TextView(this);
            tvAddr.setText(address);
            tvAddr.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            tvAddr.setTextSize(12f);
            tvAddr.setPadding(0, (int) (2 * d), 0, 0);
            root.addView(tvAddr);
        }

        TextView tvStatus = new TextView(this);
        String statusLabel = "ACTIVE".equals(status) ? "Menunggu Kamar Tersedia"
                : "NOTIFIED".equals(status) ? "Kamar Sudah Tersedia!"
                : status;
        tvStatus.setText(statusLabel);
        tvStatus.setTextColor(ContextCompat.getColor(this,
                "NOTIFIED".equals(status) ? R.color.status_tersedia : R.color.accent_gold_ink));
        tvStatus.setTextSize(11f);
        tvStatus.setTypeface(null, Typeface.BOLD);
        tvStatus.setBackgroundResource("NOTIFIED".equals(status) ? R.drawable.bg_badge_tersedia : R.drawable.bg_badge_gold);
        LinearLayout.LayoutParams stLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        stLp.topMargin = (int) (8 * d);
        tvStatus.setLayoutParams(stLp);
        tvStatus.setPadding((int) (10 * d), (int) (4 * d), (int) (10 * d), (int) (4 * d));
        root.addView(tvStatus);

        if (!note.isEmpty()) {
            TextView tvNote = new TextView(this);
            tvNote.setText("Catatan: " + note);
            tvNote.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            tvNote.setTextSize(12f);
            tvNote.setPadding(0, (int) (4 * d), 0, 0);
            root.addView(tvNote);
        }

        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        actLp.topMargin = (int) (10 * d);
        actions.setLayoutParams(actLp);

        MaterialButton btnDetail = new MaterialButton(this);
        btnDetail.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        btnDetail.setText("Lihat Kost");
        btnDetail.setAllCaps(false);
        btnDetail.setTextSize(12f);
        btnDetail.setOnClickListener(v -> {
            if (!kostId.isEmpty()) {
                Intent i = new Intent(WaitlistActivity.this, DetailKostActivity.class);
                i.putExtra("kost_id", kostId);
                startActivity(i);
            }
        });
        actions.addView(btnDetail);

        if ("ACTIVE".equals(status) && !kostId.isEmpty()) {
            MaterialButton btnCancel = new MaterialButton(this, null,
                    com.google.android.material.R.attr.materialButtonOutlinedStyle);
            LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                    0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            clp.setMarginStart((int) (8 * d));
            btnCancel.setLayoutParams(clp);
            btnCancel.setText("Batalkan");
            btnCancel.setAllCaps(false);
            btnCancel.setTextSize(12f);
            btnCancel.setOnClickListener(v -> AppDialogHelper.showConfirm(
                    this, "Batalkan Waitlist?",
                    "Kamu tidak akan lagi menerima notifikasi otomatis untuk kost ini.",
                    "Ya, Batalkan",
                    () -> cancelWaitlist(kostId)));
            actions.addView(btnCancel);
        }

        root.addView(actions);
        card.addView(root);
        return card;
    }

    private void cancelWaitlist(String kostId) {
        kostService.cancelWaitlist(kostId).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful()) {
                    Toast.makeText(WaitlistActivity.this, "Berhasil keluar dari daftar tunggu.", Toast.LENGTH_SHORT).show();
                    loadWaitlists();
                } else {
                    Toast.makeText(WaitlistActivity.this, "Gagal membatalkan (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (!isFinishing()) {
                    Toast.makeText(WaitlistActivity.this, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    private static String getStr(JsonObject o, String k, String fb) {
        return o != null && o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsString() : fb;
    }

    private static double getDouble(JsonObject o, String k, double fb) {
        return o != null && o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsDouble() : fb;
    }
}
