package com.carikostkita.ui.booking;

import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;

import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiBookingService;
import com.carikostkita.data.remote.FastApiContractService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.ui.widget.SignaturePadView;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

public class ContractDetailActivity extends AppCompatActivity {

    public static final String EXTRA_CONTRACT_ID = "EXTRA_CONTRACT_ID";
    public static final String EXTRA_BOOKING_ID = "EXTRA_BOOKING_ID";
    public static final String EXTRA_SCOPE = "EXTRA_SCOPE";

    private FastApiContractService contractService;
    private FastApiBookingService bookingService;
    private SessionManager sessionManager;

    private SwipeRefreshLayout swipeRefresh;
    private ProgressBar pbLoading;
    private TextView tvContractNumber;
    private TextView tvStatus;
    private TextView tvKostName;
    private TextView tvDueBanner;
    private TextView tvSummary;
    private TextView tvRules;
    private TextView tvHash;

    private View sectionOwnerActions;
    private MaterialButton btnIssueDraft;
    private View sectionOwnerRenewal;
    private TextView tvOwnerRenewalInfo;

    private View cardSignature;
    private SignaturePadView signaturePad;
    private EditText etTypedName;
    private CheckBox cbAgreeTerms;

    private View sectionSeekerRenewal;

    private long contractId = -1;
    private long bookingId = -1;
    private String scope = "seeker";
    private long pendingRenewalId = -1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_contract_detail);

        sessionManager = new SessionManager(this);
        if (!AuthPrompt.require(this, "membuka kontrak sewa digital")) {
            finish();
            return;
        }

        contractId = getIntent().getLongExtra(EXTRA_CONTRACT_ID, -1);
        bookingId = getIntent().getLongExtra(EXTRA_BOOKING_ID, -1);
        String passedScope = getIntent().getStringExtra(EXTRA_SCOPE);
        if (passedScope != null && !passedScope.isEmpty()) {
            scope = passedScope;
        } else {
            scope = "PEMILIK".equalsIgnoreCase(sessionManager.getActiveRoleMode()) ? "owner" : "seeker";
        }

        contractService = SupabaseClient.getInstance().createContractService();
        bookingService = SupabaseClient.getInstance().createBookingService();

        Toolbar toolbar = findViewById(R.id.toolbar_contract_detail);
        setSupportActionBar(toolbar);
        if (getSupportActionBar() != null) {
            getSupportActionBar().setDisplayHomeAsUpEnabled(true);
            getSupportActionBar().setTitle("E-Contract Sewa Kost");
        }
        toolbar.setNavigationOnClickListener(v -> finish());

        bindViews();
        swipeRefresh.setOnRefreshListener(this::loadContract);
        loadContract();
    }

    private void bindViews() {
        swipeRefresh = findViewById(R.id.swipe_contract_detail);
        pbLoading = findViewById(R.id.pb_contract_loading);
        tvContractNumber = findViewById(R.id.tv_contract_number);
        tvStatus = findViewById(R.id.tv_contract_status);
        tvKostName = findViewById(R.id.tv_contract_kost_name);
        tvDueBanner = findViewById(R.id.tv_contract_due_banner);
        tvSummary = findViewById(R.id.tv_contract_summary);
        tvRules = findViewById(R.id.tv_contract_rules);
        tvHash = findViewById(R.id.tv_contract_hash);

        sectionOwnerActions = findViewById(R.id.section_owner_actions);
        btnIssueDraft = findViewById(R.id.btn_issue_contract_draft);
        sectionOwnerRenewal = findViewById(R.id.section_owner_renewal_decision);
        tvOwnerRenewalInfo = findViewById(R.id.tv_owner_renewal_info);
        MaterialButton btnApproveRenewal = findViewById(R.id.btn_approve_renewal);
        MaterialButton btnRejectRenewal = findViewById(R.id.btn_reject_renewal);

        cardSignature = findViewById(R.id.card_signature_section);
        signaturePad = findViewById(R.id.signature_pad);
        etTypedName = findViewById(R.id.et_typed_signer_name);
        cbAgreeTerms = findViewById(R.id.cb_agree_terms);
        MaterialButton btnClearSignature = findViewById(R.id.btn_clear_signature);
        MaterialButton btnSubmitSignature = findViewById(R.id.btn_submit_signature);

        sectionSeekerRenewal = findViewById(R.id.section_seeker_renewal);
        MaterialButton btnRequestExtend = findViewById(R.id.btn_request_extend);
        MaterialButton btnRequestCheckout = findViewById(R.id.btn_request_checkout);

        btnIssueDraft.setOnClickListener(v -> showIssueDraftDialog());
        btnClearSignature.setOnClickListener(v -> signaturePad.clearSignature());
        btnSubmitSignature.setOnClickListener(v -> submitSignature());
        btnRequestExtend.setOnClickListener(v -> showRenewalDialog("EXTEND"));
        btnRequestCheckout.setOnClickListener(v -> showRenewalDialog("CHECKOUT"));
        btnApproveRenewal.setOnClickListener(v -> decideRenewal("DISETUJUI"));
        btnRejectRenewal.setOnClickListener(v -> decideRenewal("DITOLAK"));
    }

    private void loadContract() {
        pbLoading.setVisibility(View.VISIBLE);
        if (contractId > 0) {
            contractService.getContract(contractId).enqueue(new Callback<JsonObject>() {
                @Override
                public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                    if (isFinishing()) return;
                    pbLoading.setVisibility(View.GONE);
                    swipeRefresh.setRefreshing(false);
                    if (response.isSuccessful() && response.body() != null
                            && response.body().has("data") && response.body().get("data").isJsonObject()) {
                        bindV2Contract(response.body().getAsJsonObject("data"));
                    } else {
                        Toast.makeText(ContractDetailActivity.this, "Kontrak tidak ditemukan", Toast.LENGTH_SHORT).show();
                    }
                }

                @Override
                public void onFailure(Call<JsonObject> call, Throwable t) {
                    onNetworkError(t);
                }
            });
            return;
        }

        contractService.listContracts(scope, 50).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                if (response.isSuccessful() && response.body() != null && response.body().has("data")) {
                    JsonArray arr = response.body().getAsJsonArray("data");
                    JsonObject matched = null;
                    if (arr != null) {
                        for (JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            JsonObject item = el.getAsJsonObject();
                            if (bookingId <= 0 || getLong(item, "booking_id", -1) == bookingId) {
                                matched = item;
                                break;
                            }
                        }
                    }
                    if (matched != null) {
                        pbLoading.setVisibility(View.GONE);
                        swipeRefresh.setRefreshing(false);
                        contractId = getLong(matched, "id", -1);
                        bindV2Contract(matched);
                        return;
                    }
                }
                loadV1FallbackContract();
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                onNetworkError(t);
            }
        });
    }

    private void loadV1FallbackContract() {
        if (bookingId <= 0) {
            pbLoading.setVisibility(View.GONE);
            swipeRefresh.setRefreshing(false);
            tvKostName.setText("Belum Ada Kontrak Digital");
            tvSummary.setText("Silakan terbitkan draf E-Contract dari booking yang sudah disetujui.");
            return;
        }
        bookingService.getBookingContract(bookingId).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                swipeRefresh.setRefreshing(false);
                if (!response.isSuccessful() || response.body() == null
                        || !response.body().has("data") || !response.body().get("data").isJsonObject()) {
                    tvKostName.setText("Draf E-Contract Belum Diterbitkan");
                    tvSummary.setText("Booking #" + bookingId + " belum memiliki draf kontrak v2.0.");
                    sectionOwnerActions.setVisibility("owner".equals(scope) ? View.VISIBLE : View.GONE);
                    btnIssueDraft.setVisibility("owner".equals(scope) ? View.VISIBLE : View.GONE);
                    cardSignature.setVisibility(View.GONE);
                    sectionSeekerRenewal.setVisibility(View.GONE);
                    return;
                }
                JsonObject c = response.body().getAsJsonObject("data");
                long existingContractId = getLong(c, "contract_id", -1);
                if (existingContractId > 0) {
                    contractId = existingContractId;
                    loadContract();
                    return;
                }
                tvContractNumber.setText(getStr(c, "contract_number", "-"));
                tvStatus.setText(getStr(c, "status", "BELUM_DRAF"));
                tvKostName.setText(getStr(c, "kost_name", "Kost Kita"));
                tvSummary.setText("Penyewa: " + getStr(c, "tenant_name", "-")
                        + "\nPemilik: " + getStr(c, "owner_name", "-")
                        + "\nMulai: " + getStr(c, "check_in_date", "-")
                        + "\nHarga/Bulan: " + FormatUtil.formatRupiah(Math.round(getDouble(c, "monthly_price", 0))));
                tvRules.setText("Draf E-Contract resmi belum diterbitkan pemilik untuk ditandatangani.");
                sectionOwnerActions.setVisibility("owner".equals(scope) ? View.VISIBLE : View.GONE);
                btnIssueDraft.setVisibility("owner".equals(scope) ? View.VISIBLE : View.GONE);
                cardSignature.setVisibility(View.GONE);
                sectionSeekerRenewal.setVisibility(View.GONE);
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                onNetworkError(t);
            }
        });
    }

    private void bindV2Contract(JsonObject c) {
        contractId = getLong(c, "id", contractId);
        bookingId = getLong(c, "booking_id", bookingId);
        String status = getStr(c, "status", "DRAFT");
        String dueStage = getStr(c, "due_stage", "");
        long daysRem = getLong(c, "days_remaining", 999);

        tvContractNumber.setText(getStr(c, "contract_number", "-"));
        tvStatus.setText(status.replace('_', ' '));
        tvKostName.setText(getStr(c, "kost_name", "Kost #" + getLong(c, "kost_id", 0)));

        if (!dueStage.isEmpty()) {
            tvDueBanner.setVisibility(View.VISIBLE);
            tvDueBanner.setText("Jatuh tempo " + dueStage + " (" + getStr(c, "end_date", "-") + ")");
        } else if (daysRem <= 30) {
            tvDueBanner.setVisibility(View.VISIBLE);
            tvDueBanner.setText("Sisa masa sewa: " + Math.max(daysRem, 0) + " hari");
        } else {
            tvDueBanner.setVisibility(View.GONE);
        }

        String summary = "Penyewa: " + getStr(c, "tenant_name", "-") + " (" + getStr(c, "tenant_phone", "-") + ")\n"
                + "Pemilik: " + getStr(c, "owner_name", "-") + " (" + getStr(c, "owner_phone", "-") + ")\n"
                + "Unit: " + getStr(c, "room_name", "Kamar Kost") + "\n"
                + "Periode: " + getStr(c, "start_date", "-") + " s.d. " + getStr(c, "end_date", "-")
                + " (" + getLong(c, "duration_months", 1) + " bulan)\n"
                + "Sewa/Bulan: " + FormatUtil.formatRupiah(Math.round(getDouble(c, "monthly_price", 0))) + "\n"
                + "Deposit: " + FormatUtil.formatRupiah(Math.round(getDouble(c, "deposit_amount", 0)));
        tvSummary.setText(summary);

        StringBuilder rulesSb = new StringBuilder("Ketentuan Kontrak:\n");
        if (c.has("rules_snapshot") && c.get("rules_snapshot").isJsonArray()) {
            JsonArray arr = c.getAsJsonArray("rules_snapshot");
            for (int i = 0; i < arr.size(); i++) {
                rulesSb.append(i + 1).append(". ").append(arr.get(i).getAsString()).append("\n");
            }
        }
        String customTerms = getStr(c, "custom_terms", "");
        if (!customTerms.isEmpty()) {
            rulesSb.append("\nCatatan Pemilik:\n").append(customTerms);
        }
        tvRules.setText(rulesSb.toString().trim());

        String hash = getStr(c, "document_hash", "");
        if (!hash.isEmpty()) {
            tvHash.setVisibility(View.VISIBLE);
            tvHash.setText("Segel Digital SHA-256: " + hash);
        } else {
            tvHash.setVisibility(View.GONE);
        }

        boolean isOwner = "owner".equals(scope);
        boolean canSign = !isOwner && "MENUNGGU_TTD_PENGHUNI".equals(status);
        boolean canRenew = !isOwner && ("AKTIF".equals(status) || "MENUNGGU_PERPANJANGAN".equals(status));

        cardSignature.setVisibility(canSign ? View.VISIBLE : View.GONE);
        sectionSeekerRenewal.setVisibility(canRenew ? View.VISIBLE : View.GONE);

        pendingRenewalId = -1;
        if (c.has("renewals") && c.get("renewals").isJsonArray()) {
            for (JsonElement el : c.getAsJsonArray("renewals")) {
                if (!el.isJsonObject()) continue;
                JsonObject r = el.getAsJsonObject();
                if ("MENUNGGU_PEMILIK".equals(getStr(r, "status", ""))) {
                    pendingRenewalId = getLong(r, "id", -1);
                    tvOwnerRenewalInfo.setText("Pengajuan: " + getStr(r, "action_type", "")
                            + ("EXTEND".equals(getStr(r, "action_type", "")) ? " (+" + getLong(r, "additional_months", 1) + " bln)" : "")
                            + (getStr(r, "notes", "").isEmpty() ? "" : "\nCatatan: " + getStr(r, "notes", "")));
                    break;
                }
            }
        }

        boolean canOwnerEditDraft = isOwner && ("DRAFT".equals(status) || "MENUNGGU_TTD_PENGHUNI".equals(status));
        sectionOwnerActions.setVisibility(isOwner && (pendingRenewalId > 0 || canOwnerEditDraft) ? View.VISIBLE : View.GONE);
        btnIssueDraft.setVisibility(canOwnerEditDraft ? View.VISIBLE : View.GONE);
        if (canOwnerEditDraft) {
            btnIssueDraft.setText("Perbarui Draf & Tata Tertib");
        }
        sectionOwnerRenewal.setVisibility(isOwner && pendingRenewalId > 0 ? View.VISIBLE : View.GONE);
    }

    private void showIssueDraftDialog() {
        if (bookingId <= 0) return;
        EditText etCustom = new EditText(this);
        etCustom.setHint("Catatan tata tertib tambahan (opsional)");
        etCustom.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        new MaterialAlertDialogBuilder(this)
                .setTitle("Terbitkan Draf E-Contract")
                .setView(etCustom)
                .setPositiveButton("Terbitkan", (d, w) -> {
                    pbLoading.setVisibility(View.VISIBLE);
                    JsonObject body = new JsonObject();
                    String terms = etCustom.getText().toString().trim();
                    if (!terms.isEmpty()) body.addProperty("custom_terms", terms);
                    contractService.createDraftFromBooking(bookingId, body).enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            if (isFinishing()) return;
                            pbLoading.setVisibility(View.GONE);
                            if (response.isSuccessful() && response.body() != null && response.body().has("data")) {
                                Toast.makeText(ContractDetailActivity.this, "Draf kontrak diterbitkan.", Toast.LENGTH_SHORT).show();
                                bindV2Contract(response.body().getAsJsonObject("data"));
                            } else {
                                Toast.makeText(ContractDetailActivity.this, "Gagal menerbitkan draf (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                            }
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            onNetworkError(t);
                        }
                    });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void submitSignature() {
        if (contractId <= 0) return;
        if (!cbAgreeTerms.isChecked()) {
            Toast.makeText(this, "Centang persetujuan ketentuan kontrak terlebih dahulu.", Toast.LENGTH_SHORT).show();
            return;
        }
        String typed = etTypedName.getText().toString().trim();
        String sigData;
        if (signaturePad.hasSignature()) {
            sigData = signaturePad.toBase64PngDataUrl();
        } else if (typed.length() >= 3) {
            sigData = "SIGNED:" + typed;
        } else {
            Toast.makeText(this, "Gambar tanda tangan atau isi nama lengkap minimal 3 karakter.", Toast.LENGTH_SHORT).show();
            return;
        }

        pbLoading.setVisibility(View.VISIBLE);
        JsonObject body = new JsonObject();
        body.addProperty("agree_terms", true);
        body.addProperty("signature_data", sigData);
        contractService.signContract(contractId, body).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (response.isSuccessful() && response.body() != null && response.body().has("data")) {
                    Toast.makeText(ContractDetailActivity.this, "Kontrak berhasil ditandatangani & aktif.", Toast.LENGTH_SHORT).show();
                    bindV2Contract(response.body().getAsJsonObject("data"));
                } else {
                    Toast.makeText(ContractDetailActivity.this, "Gagal menandatangani (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                onNetworkError(t);
            }
        });
    }

    private void showRenewalDialog(String actionType) {
        if (contractId <= 0) return;
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (16 * getResources().getDisplayMetrics().density);
        container.setPadding(pad, pad / 2, pad, 0);

        EditText etMonths = new EditText(this);
        if ("EXTEND".equals(actionType)) {
            etMonths.setHint("Tambahan bulan sewa (contoh: 1, 3, 6)");
            etMonths.setInputType(InputType.TYPE_CLASS_NUMBER);
            etMonths.setText("1");
            container.addView(etMonths);
        }

        EditText etNote = new EditText(this);
        etNote.setHint("Catatan untuk pemilik kost (opsional)");
        etNote.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        container.addView(etNote);

        new MaterialAlertDialogBuilder(this)
                .setTitle("EXTEND".equals(actionType) ? "Ajukan Perpanjang Sewa" : "Ajukan Check-out")
                .setView(container)
                .setPositiveButton("Kirim", (d, w) -> {
                    int months = 1;
                    if ("EXTEND".equals(actionType)) {
                        try {
                            months = Math.max(1, Integer.parseInt(etMonths.getText().toString().trim()));
                        } catch (NumberFormatException ignored) {
                            months = 1;
                        }
                    }
                    pbLoading.setVisibility(View.VISIBLE);
                    JsonObject body = new JsonObject();
                    body.addProperty("action_type", actionType);
                    body.addProperty("additional_months", months);
                    String note = etNote.getText().toString().trim();
                    if (!note.isEmpty()) body.addProperty("notes", note);
                    contractService.requestRenewal(contractId, body).enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            if (isFinishing()) return;
                            pbLoading.setVisibility(View.GONE);
                            if (response.isSuccessful()) {
                                Toast.makeText(ContractDetailActivity.this, "Pengajuan dikirim ke pemilik kost.", Toast.LENGTH_SHORT).show();
                                loadContract();
                            } else {
                                Toast.makeText(ContractDetailActivity.this, "Gagal mengirim pengajuan (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                            }
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            onNetworkError(t);
                        }
                    });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void decideRenewal(String decision) {
        if (pendingRenewalId <= 0) return;
        pbLoading.setVisibility(View.VISIBLE);
        JsonObject body = new JsonObject();
        body.addProperty("decision", decision);
        contractService.decideRenewal(pendingRenewalId, body).enqueue(new Callback<JsonObject>() {
            @Override
            public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                if (isFinishing()) return;
                pbLoading.setVisibility(View.GONE);
                if (response.isSuccessful()) {
                    Toast.makeText(ContractDetailActivity.this, "Keputusan pengajuan kontrak tersimpan.", Toast.LENGTH_SHORT).show();
                    loadContract();
                } else {
                    Toast.makeText(ContractDetailActivity.this, "Gagal memproses pengajuan (" + response.code() + ")", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onFailure(Call<JsonObject> call, Throwable t) {
                onNetworkError(t);
            }
        });
    }

    private void onNetworkError(Throwable t) {
        if (isFinishing()) return;
        pbLoading.setVisibility(View.GONE);
        swipeRefresh.setRefreshing(false);
        Toast.makeText(this, "Koneksi gagal: " + (t != null ? t.getMessage() : "unknown"), Toast.LENGTH_SHORT).show();
    }

    private static String getStr(JsonObject o, String key, String fallback) {
        return o != null && o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsString() : fallback;
    }

    private static long getLong(JsonObject o, String key, long fallback) {
        return o != null && o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsLong() : fallback;
    }

    private static double getDouble(JsonObject o, String key, double fallback) {
        return o != null && o.has(key) && !o.get(key).isJsonNull() ? o.get(key).getAsDouble() : fallback;
    }
}
