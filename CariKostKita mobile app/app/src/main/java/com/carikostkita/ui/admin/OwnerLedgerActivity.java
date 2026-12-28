package com.carikostkita.ui.admin;

import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.text.InputType;
import android.view.View;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiOwnerStatsService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.util.AppDialogHelper;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.io.File;
import java.io.FileOutputStream;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;

import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur I (v2.0): Pembukuan Keuangan Pemilik, Catatan Pengeluaran, Ekspor CSV & Cetak PDF. */
public class OwnerLedgerActivity extends AppCompatActivity {

    private FastApiOwnerStatsService statsService;
    private SwipeRefreshLayout swipeRefresh;
    private ProgressBar pbLoading;
    private TextView tvNetProfit;
    private TextView tvMetrics;
    private TextView tvKpiIncome;
    private TextView tvKpiArrears;
    private TextView tvKpiExpenses;
    private TextView tvKpiOccupancy;
    private LinearLayout containerProperties;
    private LinearLayout containerExpenses;

    private JsonObject latestSummary;
    private JsonArray latestExpenses = new JsonArray();
    private WebView printWebView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_owner_ledger);

        if (!AuthPrompt.require(this, "melihat pembukuan keuangan pemilik")) {
            finish();
            return;
        }

        statsService = SupabaseClient.getInstance().createOwnerStatsService();

        findViewById(R.id.btn_owner_ledger_back).setOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_owner_ledger);
        pbLoading = findViewById(R.id.pb_owner_ledger);
        tvNetProfit = findViewById(R.id.tv_ledger_net_profit);
        tvMetrics = findViewById(R.id.tv_ledger_metrics);
        tvKpiIncome = findViewById(R.id.tv_kpi_income);
        tvKpiArrears = findViewById(R.id.tv_kpi_arrears);
        tvKpiExpenses = findViewById(R.id.tv_kpi_expenses);
        tvKpiOccupancy = findViewById(R.id.tv_kpi_occupancy);
        containerProperties = findViewById(R.id.container_ledger_properties);
        containerExpenses = findViewById(R.id.container_ledger_expenses);

        MaterialButton btnCsv = findViewById(R.id.btn_ledger_export_csv);
        MaterialButton btnPdf = findViewById(R.id.btn_ledger_print_pdf);
        MaterialButton btnAddExpense = findViewById(R.id.btn_ledger_add_expense);

        btnCsv.setOnClickListener(v -> exportCsvReport());
        btnPdf.setOnClickListener(v -> printMonochromePdf());
        btnAddExpense.setOnClickListener(v -> showAddExpenseDialog());
        swipeRefresh.setOnRefreshListener(this::loadAll);

        loadAll();
    }

    private void loadAll() {
        pbLoading.setVisibility(View.VISIBLE);
        statsService.getLedgerSummary(null, null, null).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful() && response.body() != null
                        && response.body().has("data") && response.body().get("data").isJsonObject()) {
                    latestSummary = response.body().getAsJsonObject("data");
                    renderSummary(latestSummary);
                } else {
                    tvMetrics.setText("Gagal memuat ringkasan pembukuan (" + response.code() + ").");
                }
                loadExpenses();
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                tvMetrics.setText("Koneksi gagal. Tarik ke bawah untuk coba lagi.");
            }
        });
    }

    private void loadExpenses() {
        statsService.listLedgerExpenses(null, null, null).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (response.isSuccessful() && response.body() != null
                        && response.body().has("data") && response.body().get("data").isJsonArray()) {
                    latestExpenses = response.body().getAsJsonArray("data");
                    renderExpenses(latestExpenses);
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
            }
        });
    }

    private void renderSummary(JsonObject d) {
        double income = getDouble(d, "total_income", 0);
        double arrears = getDouble(d, "total_arrears", 0);
        double expenses = getDouble(d, "total_expenses", 0);
        double net = getDouble(d, "net_profit", 0);
        double occ = getDouble(d, "occupancy_rate_pct", 0);
        long occupied = getLong(d, "occupied_rooms", 0);
        long totalRooms = getLong(d, "total_rooms", 0);

        tvNetProfit.setText(FormatUtil.formatRupiah(Math.round(net)));
        tvMetrics.setText(String.format(Locale.US, "Kamar terisi %d dari %d unit (%.1f%%)", occupied, totalRooms, occ));
        if (tvKpiIncome != null) tvKpiIncome.setText(FormatUtil.formatRupiah(Math.round(income)));
        if (tvKpiArrears != null) tvKpiArrears.setText(FormatUtil.formatRupiah(Math.round(arrears)));
        if (tvKpiExpenses != null) tvKpiExpenses.setText(FormatUtil.formatRupiah(Math.round(expenses)));
        if (tvKpiOccupancy != null) tvKpiOccupancy.setText(String.format(Locale.US, "%d/%d (%.0f%%)", occupied, totalRooms, occ));

        containerProperties.removeAllViews();
        if (d.has("per_kost_breakdown") && d.get("per_kost_breakdown").isJsonArray()) {
            JsonArray arr = d.getAsJsonArray("per_kost_breakdown");
            if (arr.size() == 0) {
                addSimpleNote(containerProperties, "Belum ada properti kost terdaftar.");
            } else {
                for (JsonElement el : arr) {
                    if (el.isJsonObject()) {
                        containerProperties.addView(buildPropertyCard(el.getAsJsonObject()));
                    }
                }
            }
        }
    }

    private View buildPropertyCard(JsonObject p) {
        float d = getResources().getDisplayMetrics().density;
        int pad = (int) (12 * d);
        MaterialCardView card = makeCard();
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, pad);

        TextView tvName = new TextView(this);
        tvName.setText(getStr(p, "kost_name", "Kost #" + getLong(p, "kost_id", 0)));
        tvName.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvName.setTextSize(14f);
        tvName.setTypeface(null, Typeface.BOLD);
        root.addView(tvName);

        TextView tvLine = new TextView(this);
        tvLine.setText(
                "Kamar Terisi: " + getLong(p, "occupied_rooms", 0) + "/" + getLong(p, "total_rooms", 0)
                        + "  •  Masuk: " + FormatUtil.formatRupiah(Math.round(getDouble(p, "income", 0)))
                        + "\nKeluar: " + FormatUtil.formatRupiah(Math.round(getDouble(p, "expenses", 0)))
                        + "  •  Laba: " + FormatUtil.formatRupiah(Math.round(getDouble(p, "net_profit", 0))));
        tvLine.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tvLine.setTextSize(12f);
        tvLine.setPadding(0, (int) (4 * d), 0, 0);
        root.addView(tvLine);

        card.addView(root);
        return card;
    }

    private void renderExpenses(JsonArray arr) {
        containerExpenses.removeAllViews();
        if (arr == null || arr.size() == 0) {
            addSimpleNote(containerExpenses, "Belum ada catatan pengeluaran operasional atau perbaikan.");
            return;
        }
        float d = getResources().getDisplayMetrics().density;
        int pad = (int) (12 * d);
        for (JsonElement el : arr) {
            if (!el.isJsonObject()) continue;
            JsonObject exp = el.getAsJsonObject();
            long expId = getLong(exp, "id", -1);

            MaterialCardView card = makeCard();
            LinearLayout root = new LinearLayout(this);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setPadding(pad, pad, pad, pad);

            LinearLayout top = new LinearLayout(this);
            top.setOrientation(LinearLayout.HORIZONTAL);
            TextView tvTitle = new TextView(this);
            tvTitle.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            tvTitle.setText(getStr(exp, "title", "Pengeluaran") + " (" + getStr(exp, "category", "LAINNYA") + ")");
            tvTitle.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
            tvTitle.setTextSize(13f);
            tvTitle.setTypeface(null, Typeface.BOLD);

            TextView tvAmt = new TextView(this);
            tvAmt.setText(FormatUtil.formatRupiah(Math.round(getDouble(exp, "amount", 0))));
            tvAmt.setTextColor(ContextCompat.getColor(this, R.color.primary));
            tvAmt.setTextSize(13f);
            tvAmt.setTypeface(null, Typeface.BOLD);
            top.addView(tvTitle);
            top.addView(tvAmt);
            root.addView(top);

            TextView tvSub = new TextView(this);
            String note = getStr(exp, "notes", "");
            tvSub.setText(getStr(exp, "expense_date", "-") + "  •  " + getStr(exp, "kost_name", "Kost")
                    + (note.isEmpty() ? "" : "\nCatatan: " + note));
            tvSub.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            tvSub.setTextSize(12f);
            tvSub.setPadding(0, (int) (4 * d), 0, 0);
            root.addView(tvSub);

            if (expId > 0) {
                TextView tvDel = new TextView(this);
                tvDel.setText("Hapus catatan");
                tvDel.setTextColor(ContextCompat.getColor(this, R.color.status_penuh));
                tvDel.setTextSize(12f);
                tvDel.setTypeface(null, Typeface.BOLD);
                tvDel.setPadding(0, (int) (6 * d), 0, 0);
                tvDel.setOnClickListener(v -> AppDialogHelper.showConfirm(
                        this, "Hapus Pengeluaran?",
                        "Catatan pengeluaran ini akan dihapus dari pembukuan.",
                        "Hapus",
                        () -> deleteExpense(expId)));
                root.addView(tvDel);
            }

            card.addView(root);
            containerExpenses.addView(card);
        }
    }

    private void deleteExpense(long expId) {
        statsService.deleteLedgerExpense(expId).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful()) {
                    Toast.makeText(OwnerLedgerActivity.this, "Catatan pengeluaran dihapus.", Toast.LENGTH_SHORT).show();
                    loadAll();
                } else {
                    Toast.makeText(OwnerLedgerActivity.this, "Gagal menghapus (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                if (!isFinishing()) Toast.makeText(OwnerLedgerActivity.this, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void showAddExpenseDialog() {
        JsonArray kostBreakdown = latestSummary != null && latestSummary.has("per_kost_breakdown")
                && latestSummary.get("per_kost_breakdown").isJsonArray()
                ? latestSummary.getAsJsonArray("per_kost_breakdown") : null;
        if (kostBreakdown == null || kostBreakdown.size() == 0) {
            Toast.makeText(this, "Tambahkan properti kost terlebih dahulu.", Toast.LENGTH_SHORT).show();
            return;
        }
        List<Long> kostIds = new ArrayList<>();
        List<String> kostNames = new ArrayList<>();
        for (int i = 0; i < kostBreakdown.size(); i++) {
            JsonObject obj = kostBreakdown.get(i).getAsJsonObject();
            if (obj.has("kost_id")) {
                kostIds.add(obj.get("kost_id").getAsLong());
                kostNames.add(getStr(obj, "kost_name", "Kost #" + obj.get("kost_id").getAsLong()));
            }
        }
        if (kostIds.isEmpty()) return;

        float density = getResources().getDisplayMetrics().density;
        int pad = (int) (16 * density);
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(pad, (int) (8 * density), pad, 0);

        Spinner spKost = new Spinner(this);
        spKost.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, kostNames));

        String[] categories = {"PERBAIKAN", "LISTRIK", "AIR", "KEBERSIHAN", "INTERNET", "PAJAK", "LAINNYA"};
        Spinner spCategory = new Spinner(this);
        spCategory.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, categories));

        EditText etTitle = new EditText(this);
        etTitle.setHint("Judul pengeluaran (mis. Perbaikan AC)");

        EditText etAmount = new EditText(this);
        etAmount.setHint("Nominal (Rp)");
        etAmount.setInputType(InputType.TYPE_CLASS_NUMBER);

        EditText etNote = new EditText(this);
        etNote.setHint("Catatan tambahan (opsional)");

        form.addView(spKost);
        form.addView(spCategory);
        form.addView(etTitle);
        form.addView(etAmount);
        form.addView(etNote);

        new MaterialAlertDialogBuilder(this)
                .setTitle("Catat Pengeluaran Kost")
                .setView(form)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Simpan", (dlg, w) -> {
                    String title = etTitle.getText().toString().trim();
                    String amtStr = etAmount.getText().toString().trim();
                    if (title.isEmpty() || amtStr.isEmpty()) {
                        Toast.makeText(this, "Judul dan nominal wajib diisi.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    double amount;
                    try {
                        amount = Double.parseDouble(amtStr);
                    } catch (NumberFormatException e) {
                        Toast.makeText(this, "Nominal tidak valid.", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    int idx = Math.max(0, spKost.getSelectedItemPosition());
                    JsonObject body = new JsonObject();
                    body.addProperty("kost_id", kostIds.get(idx));
                    body.addProperty("category", categories[Math.max(0, spCategory.getSelectedItemPosition())]);
                    body.addProperty("title", title);
                    body.addProperty("amount", amount);
                    body.addProperty("expense_date", new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()));
                    String note = etNote.getText().toString().trim();
                    if (!note.isEmpty()) body.addProperty("notes", note);

                    statsService.createLedgerExpense(body).enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            if (isFinishing()) return;
                            if (response.isSuccessful()) {
                                Toast.makeText(OwnerLedgerActivity.this, "Pengeluaran berhasil dicatat.", Toast.LENGTH_SHORT).show();
                                loadAll();
                            } else {
                                Toast.makeText(OwnerLedgerActivity.this, "Gagal menyimpan (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                            }
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            if (!isFinishing()) Toast.makeText(OwnerLedgerActivity.this, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                        }
                    });
                })
                .show();
    }

    /** Unduh CSV resmi dari backend lalu bagikan via FileProvider (cache/exports). */
    private void exportCsvReport() {
        pbLoading.setVisibility(View.VISIBLE);
        statsService.exportLedgerCsv(null, null, null).enqueue(new Callback<ResponseBody>() {
            @Override
            public void onResponse(Call<ResponseBody> call, Response<ResponseBody> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (!response.isSuccessful() || response.body() == null) {
                    Toast.makeText(OwnerLedgerActivity.this, "Gagal mengekspor CSV (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                    return;
                }
                try {
                    byte[] bytes = response.body().bytes();
                    File exportDir = new File(getCacheDir(), "exports");
                    if (!exportDir.exists()) exportDir.mkdirs();
                    String stamp = new SimpleDateFormat("yyyyMMdd-HHmm", Locale.US).format(new Date());
                    File outFile = new File(exportDir, "pembukuan-carikostkita-" + stamp + ".csv");
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                    }
                    Uri uri = FileProvider.getUriForFile(
                            OwnerLedgerActivity.this,
                            getPackageName() + ".fileprovider",
                            outFile);
                    Intent share = new Intent(Intent.ACTION_SEND);
                    share.setType("text/csv");
                    share.putExtra(Intent.EXTRA_SUBJECT, "Laporan Pembukuan CariKostKita");
                    share.putExtra(Intent.EXTRA_STREAM, uri);
                    share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(share, "Bagikan / Simpan Laporan CSV"));
                } catch (Exception e) {
                    Toast.makeText(OwnerLedgerActivity.this, "Gagal membuat file CSV: " + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            }

            @Override
            public void onFailure(Call<ResponseBody> call, Throwable t) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                Toast.makeText(OwnerLedgerActivity.this, "Koneksi gagal saat ekspor CSV.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    /** Cetak / Simpan PDF monokrom bersih via Android PrintManager + WebView. */
    private void printMonochromePdf() {
        if (latestSummary == null) {
            Toast.makeText(this, "Data pembukuan belum siap dicetak.", Toast.LENGTH_SHORT).show();
            return;
        }
        String html = buildMonochromeHtmlReport();
        WebView wv = new WebView(this);
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (isFinishing()) return;
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (pm == null) {
                    Toast.makeText(OwnerLedgerActivity.this, "Layanan cetak PDF tidak tersedia.", Toast.LENGTH_SHORT).show();
                    return;
                }
                String jobName = "Laporan_Pembukuan_CariKostKita";
                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(jobName);
                pm.print(jobName, adapter, new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .build());
                printWebView = null;
            }
        });
        printWebView = wv;
        wv.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private String buildMonochromeHtmlReport() {
        String dateNow = new SimpleDateFormat("dd MMM yyyy HH:mm", new Locale("in", "ID")).format(new Date());
        double income = getDouble(latestSummary, "total_income", 0);
        double arrears = getDouble(latestSummary, "total_arrears", 0);
        double expenses = getDouble(latestSummary, "total_expenses", 0);
        double net = getDouble(latestSummary, "net_profit", 0);
        double occ = getDouble(latestSummary, "occupancy_rate_pct", 0);

        StringBuilder propRows = new StringBuilder();
        if (latestSummary.has("per_kost_breakdown") && latestSummary.get("per_kost_breakdown").isJsonArray()) {
            for (JsonElement el : latestSummary.getAsJsonArray("per_kost_breakdown")) {
                if (!el.isJsonObject()) continue;
                JsonObject p = el.getAsJsonObject();
                propRows.append("<tr><td>").append(esc(getStr(p, "kost_name", "-"))).append("</td>")
                        .append("<td class='num'>").append(getLong(p, "occupied_rooms", 0)).append("/").append(getLong(p, "total_rooms", 0)).append("</td>")
                        .append("<td class='num'>").append(esc(FormatUtil.formatRupiah(Math.round(getDouble(p, "income", 0))))).append("</td>")
                        .append("<td class='num'>").append(esc(FormatUtil.formatRupiah(Math.round(getDouble(p, "expenses", 0))))).append("</td>")
                        .append("<td class='num'><strong>").append(esc(FormatUtil.formatRupiah(Math.round(getDouble(p, "net_profit", 0))))).append("</strong></td></tr>");
            }
        }

        StringBuilder expRows = new StringBuilder();
        for (JsonElement el : latestExpenses) {
            if (!el.isJsonObject()) continue;
            JsonObject e = el.getAsJsonObject();
            expRows.append("<tr><td>").append(esc(getStr(e, "expense_date", "-"))).append("</td>")
                    .append("<td>").append(esc(getStr(e, "kost_name", "-"))).append("</td>")
                    .append("<td>").append(esc(getStr(e, "category", "-"))).append("</td>")
                    .append("<td>").append(esc(getStr(e, "title", "-"))).append("</td>")
                    .append("<td class='num'>").append(esc(FormatUtil.formatRupiah(Math.round(getDouble(e, "amount", 0))))).append("</td></tr>");
        }
        if (expRows.length() == 0) {
            expRows.append("<tr><td colspan='5'>Tidak ada catatan pengeluaran.</td></tr>");
        }

        return "<!DOCTYPE html><html><head><meta charset='utf-8'><style>"
                + "body{font-family:sans-serif;color:#000;background:#fff;margin:20px;font-size:11px;line-height:1.45;}"
                + "h1{font-size:16px;margin:0 0 4px 0;border-bottom:2px solid #000;padding-bottom:6px;}"
                + ".meta{font-size:10px;margin-bottom:14px;}"
                + "table{width:100%;border-collapse:collapse;margin:10px 0 18px 0;}"
                + "th,td{border:1px solid #000;padding:6px 8px;text-align:left;vertical-align:top;}"
                + "th{background:#f2f2f2;font-weight:bold;}"
                + ".num{text-align:right;white-space:nowrap;}"
                + "h2{font-size:13px;margin:14px 0 6px 0;}"
                + "</style></head><body>"
                + "<h1>LAPORAN PEMBUKUAN KEUANGAN PEMILIK — CARIKOSTKITA</h1>"
                + "<div class='meta'>Dicetak pada: " + esc(dateNow) + "</div>"
                + "<table><tr><th>Pemasukan Lunas</th><th>Tunggakan Aktif</th><th>Total Pengeluaran</th><th>Laba Bersih</th><th>Okupansi</th></tr>"
                + "<tr><td class='num'>" + esc(FormatUtil.formatRupiah(Math.round(income))) + "</td>"
                + "<td class='num'>" + esc(FormatUtil.formatRupiah(Math.round(arrears))) + "</td>"
                + "<td class='num'>" + esc(FormatUtil.formatRupiah(Math.round(expenses))) + "</td>"
                + "<td class='num'><strong>" + esc(FormatUtil.formatRupiah(Math.round(net))) + "</strong></td>"
                + "<td class='num'>" + String.format(Locale.US, "%.1f%%", occ) + "</td></tr></table>"
                + "<h2>Ringkasan per Properti</h2>"
                + "<table><tr><th>Nama Kost</th><th class='num'>Terisi</th><th class='num'>Pemasukan</th><th class='num'>Pengeluaran</th><th class='num'>Laba Bersih</th></tr>"
                + propRows + "</table>"
                + "<h2>Catatan Pengeluaran Operasional &amp; Perbaikan</h2>"
                + "<table><tr><th>Tanggal</th><th>Kost</th><th>Kategori</th><th>Judul</th><th class='num'>Nominal</th></tr>"
                + expRows + "</table>"
                + "</body></html>";
    }

    private MaterialCardView makeCard() {
        float d = getResources().getDisplayMetrics().density;
        MaterialCardView card = new MaterialCardView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = (int) (10 * d);
        card.setLayoutParams(lp);
        card.setRadius(12 * d);
        card.setCardElevation(0f);
        card.setStrokeWidth((int) d);
        card.setStrokeColor(ContextCompat.getColor(this, R.color.border));
        card.setCardBackgroundColor(ContextCompat.getColor(this, R.color.surface));
        return card;
    }

    private void addSimpleNote(LinearLayout parent, String text) {
        TextView tv = new TextView(this);
        tv.setText(text);
        tv.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        tv.setTextSize(13f);
        parent.addView(tv);
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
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
