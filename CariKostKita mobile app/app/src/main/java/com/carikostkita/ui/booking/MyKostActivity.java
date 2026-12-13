package com.carikostkita.ui.booking;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiBookingService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class MyKostActivity extends AppCompatActivity {

    private FastApiBookingService bookingService;
    private SwipeRefreshLayout swipeRefresh;
    private View scrollContent;
    private View layoutEmpty;
    private TextView tvEmptyTitle;
    private TextView tvEmptyDesc;
    private ProgressBar pbLoading;
    private TextView tvKostName;
    private TextView tvRoomInfo;
    private TextView tvAddress;
    private LinearLayout containerInvoices;
    private LinearLayout containerTickets;
    private long activeBookingId = -1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_my_kost);

        if (!AuthPrompt.require(this, "membuka portal Kost Saya")) {
            finish();
            return;
        }

        bookingService = SupabaseClient.getInstance().createBookingService();

        Toolbar toolbar = findViewById(R.id.toolbar_my_kost);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
            getSupportActionBar().setTitle("Kost Saya");
        }
        toolbar.setNavigationOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_my_kost);
        scrollContent = findViewById(R.id.scroll_my_kost);
        layoutEmpty = findViewById(R.id.layout_my_kost_empty);
        tvEmptyTitle = findViewById(R.id.tv_my_kost_empty_title);
        tvEmptyDesc = findViewById(R.id.tv_my_kost_empty_desc);
        pbLoading = findViewById(R.id.pb_my_kost_loading);
        tvKostName = findViewById(R.id.tv_my_kost_name);
        tvRoomInfo = findViewById(R.id.tv_my_kost_room);
        tvAddress = findViewById(R.id.tv_my_kost_address);
        containerInvoices = findViewById(R.id.container_my_kost_invoices);
        containerTickets = findViewById(R.id.container_my_kost_tickets);

        MaterialButton btnComplain = findViewById(R.id.btn_my_kost_complain);
        btnComplain.setOnClickListener(v -> showComplainDialog());
        MaterialButton btnContract = findViewById(R.id.btn_my_kost_contract);
        if (btnContract != null) {
            btnContract.setOnClickListener(v -> showActiveContract());
        }

        swipeRefresh.setOnRefreshListener(this::loadMyKost);
        loadMyKost();
    }

    private void loadMyKost() {
        pbLoading.setVisibility(View.VISIBLE);
        bookingService.getMyKost().enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null
                        || !response.body().has("data") || !response.body().get("data").isJsonObject()) {
                    scrollContent.setVisibility(View.GONE);
                    layoutEmpty.setVisibility(View.VISIBLE);
                    tvEmptyTitle.setText("Gagal Memuat Portal");
                    tvEmptyDesc.setText("Tarik ke bawah untuk mencoba lagi.");
                    return;
                }

                JsonObject data = response.body().getAsJsonObject("data");
                boolean hasActive = data.has("has_active_kost") && data.get("has_active_kost").getAsBoolean();
                if (!hasActive) {
                    scrollContent.setVisibility(View.GONE);
                    layoutEmpty.setVisibility(View.VISIBLE);
                    tvEmptyTitle.setText("Belum Ada Kost Aktif");
                    tvEmptyDesc.setText("Setelah booking kost disetujui dan pembayaran terverifikasi LUNAS, status hunian dan tagihanmu akan tampil di sini.");
                    return;
                }

                layoutEmpty.setVisibility(View.GONE);
                scrollContent.setVisibility(View.VISIBLE);

                JsonObject kost = data.has("kost") && data.get("kost").isJsonObject()
                        ? data.getAsJsonObject("kost") : new JsonObject();
                JsonObject room = data.has("room") && data.get("room").isJsonObject()
                        ? data.getAsJsonObject("room") : null;
                JsonObject booking = data.has("booking") && data.get("booking").isJsonObject()
                        ? data.getAsJsonObject("booking") : new JsonObject();
                activeBookingId = booking.has("id") && !booking.get("id").isJsonNull()
                        ? booking.get("id").getAsLong() : -1;

                tvKostName.setText(getStr(kost, "name", "Kost Aktif"));
                String roomLabel = room != null
                        ? getStr(room, "name", "Kamar") + " (" + getStr(room, "room_type", "Standar") + ")"
                        : "Sewa Aktif";
                double monthlyPrice = booking.has("monthly_price") && !booking.get("monthly_price").isJsonNull()
                        ? booking.get("monthly_price").getAsDouble() : 0;
                tvRoomInfo.setText(roomLabel + " • " + FormatUtil.formatRupiah(Math.round(monthlyPrice)) + "/bln");
                String addr = getStr(kost, "address", "");
                String dist = getStr(kost, "district", "");
                tvAddress.setText(dist.isEmpty() ? addr : addr + ", " + dist);

                renderInvoices(data.getAsJsonArray("invoices"));
                renderTickets(data.getAsJsonArray("tickets"));
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                scrollContent.setVisibility(View.GONE);
                layoutEmpty.setVisibility(View.VISIBLE);
                tvEmptyTitle.setText("Koneksi Bermasalah");
                tvEmptyDesc.setText("Periksa koneksi internet lalu tarik ke bawah untuk mencoba lagi.");
            }
        });
    }

    private void renderInvoices(JsonArray arr) {
        containerInvoices.removeAllViews();
        if (arr == null || arr.size() == 0) {
            containerInvoices.addView(makeHint("Belum ada riwayat tagihan."));
            return;
        }
        for (JsonElement el : arr) {
            if (!el.isJsonObject()) continue;
            JsonObject inv = el.getAsJsonObject();
            long invId = inv.has("id") && !inv.get("id").isJsonNull() ? inv.get("id").getAsLong() : -1L;
            String invNo = getStr(inv, "invoice_number", "-");
            String status = getStr(inv, "status", "BELUM_BAYAR");
            double amt = inv.has("amount") && !inv.get("amount").isJsonNull() ? inv.get("amount").getAsDouble() : 0;
            String due = getStr(inv, "due_date", "-");
            View card = makeSimpleCard(
                    invNo + " • " + status,
                    FormatUtil.formatRupiah(Math.round(amt)) + " • Jatuh tempo: " + due + "\nKetuk untuk lihat rincian utilitas");
            if (invId > 0) {
                card.setOnClickListener(v -> showInvoiceLineItemsDialog(invId, invNo, amt));
            }
            containerInvoices.addView(card);
        }
    }

    /** Fitur E (Iqbal): Tampilkan rincian item utilitas tagihan (aman untuk invoice v1). */
    private void showInvoiceLineItemsDialog(long invoiceId, String invoiceNumber, double fallbackAmount) {
        SupabaseClient.getInstance()
                .createUtilityService()
                .getInvoiceLineItems(invoiceId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        if (!response.isSuccessful() || response.body() == null) {
                            Toast.makeText(MyKostActivity.this, "Gagal memuat rincian tagihan.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        JsonObject body = response.body();
                        JsonArray items = body.has("data") && body.get("data").isJsonArray()
                                ? body.getAsJsonArray("data") : null;
                        StringBuilder sb = new StringBuilder();
                        if (items == null || items.size() == 0) {
                            sb.append("Tagihan paket standar (belum dipecah per komponen utilitas).\n\nTotal Tagihan: ")
                                    .append(FormatUtil.formatRupiah(Math.round(fallbackAmount)));
                        } else {
                            for (JsonElement el : items) {
                                if (!el.isJsonObject()) continue;
                                JsonObject item = el.getAsJsonObject();
                                String desc = getStr(item, "description", "Komponen");
                                double itemAmt = item.has("amount") && !item.get("amount").isJsonNull()
                                        ? item.get("amount").getAsDouble() : 0;
                                sb.append("• ").append(desc).append(": ")
                                        .append(FormatUtil.formatRupiah(Math.round(itemAmt))).append("\n");
                            }
                            double total = body.has("invoice_amount") && !body.get("invoice_amount").isJsonNull()
                                    ? body.get("invoice_amount").getAsDouble() : fallbackAmount;
                            sb.append("\nTotal Tagihan: ").append(FormatUtil.formatRupiah(Math.round(total)));
                        }
                        new MaterialAlertDialogBuilder(MyKostActivity.this)
                                .setTitle("Rincian " + invoiceNumber)
                                .setMessage(sb.toString().trim())
                                .setPositiveButton("Tutup", null)
                                .show();
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isFinishing()) {
                            Toast.makeText(MyKostActivity.this, "Gagal memuat rincian tagihan.", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
    }

    private void renderTickets(JsonArray arr) {
        containerTickets.removeAllViews();
        if (arr == null || arr.size() == 0) {
            containerTickets.addView(makeHint("Belum ada tiket komplain fasilitas."));
            return;
        }
        for (JsonElement el : arr) {
            if (!el.isJsonObject()) continue;
            JsonObject t = el.getAsJsonObject();
            String title = getStr(t, "title", "Komplain");
            String cat = getStr(t, "category", "Fasilitas");
            String status = getStr(t, "status", "BARU");
            String desc = getStr(t, "description", "");
            containerTickets.addView(makeSimpleCard(
                    "[" + cat + "] " + title + " • " + status,
                    desc.isEmpty() ? "Menunggu tindak lanjut pemilik." : desc));
        }
    }

    private void showComplainDialog() {
        float d = getResources().getDisplayMetrics().density;
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * d);
        form.setPadding(pad, (int) (8 * d), pad, 0);

        EditText etCat = new EditText(this);
        etCat.setHint("Kategori (misal: AC, Air, Listrik, WiFi)");
        EditText etTitle = new EditText(this);
        etTitle.setHint("Judul keluhan");
        EditText etDesc = new EditText(this);
        etDesc.setHint("Deskripsi detail kerusakan...");

        form.addView(etCat);
        form.addView(etTitle);
        form.addView(etDesc);

        new MaterialAlertDialogBuilder(this)
                .setTitle("Kirim Komplain Fasilitas")
                .setView(form)
                .setPositiveButton("Kirim", (dlg, w) -> {
                    String title = etTitle.getText().toString().trim();
                    if (title.length() < 3) {
                        Toast.makeText(this, "Judul keluhan minimal 3 karakter.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    JsonObject body = new JsonObject();
                    String cat = etCat.getText().toString().trim();
                    body.addProperty("category", cat.isEmpty() ? "Fasilitas" : cat);
                    body.addProperty("title", title);
                    body.addProperty("description", etDesc.getText().toString().trim());
                    bookingService.submitMyKostTicket(body).enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            if (isFinishing()) return;
                            if (response.isSuccessful()) {
                                Toast.makeText(MyKostActivity.this, "Komplain dikirim ke pemilik.", Toast.LENGTH_SHORT).show();
                                loadMyKost();
                            } else {
                                Toast.makeText(MyKostActivity.this, "Gagal mengirim (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                            }
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            if (isFinishing()) return;
                            Toast.makeText(MyKostActivity.this, "Koneksi gagal: " + t.getMessage(), Toast.LENGTH_SHORT).show();
                        }
                    });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void showActiveContract() {
        if (activeBookingId <= 0) {
            Toast.makeText(this, "Kontrak aktif tidak ditemukan.", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(this, ContractDetailActivity.class);
        intent.putExtra(ContractDetailActivity.EXTRA_BOOKING_ID, activeBookingId);
        intent.putExtra(ContractDetailActivity.EXTRA_SCOPE, "seeker");
        startActivity(intent);
    }

    private View makeSimpleCard(String title, String subtitle) {
        float d = getResources().getDisplayMetrics().density;
        MaterialCardView card = new MaterialCardView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) (8 * d);
        card.setLayoutParams(lp);
        card.setRadius(12 * d);
        card.setCardElevation(0f);
        card.setStrokeWidth((int) d);
        card.setStrokeColor(ContextCompat.getColor(this, R.color.border));
        card.setCardBackgroundColor(ContextCompat.getColor(this, R.color.surface));

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (12 * d);
        box.setPadding(pad, pad, pad, pad);

        TextView tv1 = new TextView(this);
        tv1.setText(title);
        tv1.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tv1.setTextSize(13f);
        tv1.setTypeface(null, android.graphics.Typeface.BOLD);

        TextView tv2 = new TextView(this);
        tv2.setText(subtitle);
        tv2.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tv2.setTextSize(12f);

        box.addView(tv1);
        box.addView(tv2);
        card.addView(box);
        return card;
    }

    private TextView makeHint(String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tv.setTextSize(13f);
        return tv;
    }

    private static String getStr(JsonObject obj, String key, String fallback) {
        return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsString() : fallback;
    }
}
