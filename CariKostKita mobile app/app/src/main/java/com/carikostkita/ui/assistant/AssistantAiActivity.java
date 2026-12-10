package com.carikostkita.ui.assistant;

import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.carikostkita.R;
import com.carikostkita.data.remote.FastApiAssistantService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.AssistantSearchRequest;
import com.carikostkita.data.remote.dto.AssistantSearchResponse;
import com.carikostkita.data.remote.dto.KostDto;
import com.carikostkita.ui.detail.DetailKostActivity;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.FormatUtil;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/**
 * Layar Asisten AI Pencarian Kost Bahasa Natural (Fitur K - v2.0).
 * Menggunakan Hybrid AI + database kost nyata melalui POST /api/v1/assistant/search.
 */
public class AssistantAiActivity extends AppCompatActivity {

    private static class ChatItem {
        final boolean isUser;
        final String text;
        final List<KostDto> items;

        ChatItem(boolean isUser, String text, List<KostDto> items) {
            this.isUser = isUser;
            this.text = text;
            this.items = items;
        }
    }

    private final List<ChatItem> messages = new ArrayList<>();
    private MessageAdapter adapter;
    private RecyclerView rvMessages;
    private EditText etInput;
    private ImageButton btnSend;
    private TextView tvTyping;
    private FastApiAssistantService assistantService;
    private boolean isLoading = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_assistant_ai);

        assistantService = SupabaseClient.getInstance().createAssistantService();

        rvMessages = findViewById(R.id.rv_assistant_messages);
        etInput = findViewById(R.id.et_assistant_input);
        btnSend = findViewById(R.id.btn_assistant_send);
        tvTyping = findViewById(R.id.tv_assistant_typing);

        View btnBack = findViewById(R.id.btn_assistant_back);
        if (btnBack != null) {
            btnBack.setOnClickListener(v -> finish());
        }

        adapter = new MessageAdapter();
        LinearLayoutManager lm = new LinearLayoutManager(this);
        lm.setStackFromEnd(true);
        rvMessages.setLayoutManager(lm);
        rvMessages.setAdapter(adapter);

        messages.add(new ChatItem(
                false,
                "Halo! Saya Asisten AI CariKostKita. Tanya apa saja atau tulis kriteria kost yang Anda cari (contoh: kost putri dekat LP3I di bawah 850rb ada WiFi).",
                null
        ));
        adapter.notifyItemInserted(0);

        int[] quickChipIds = {
                R.id.chip_prompt_1, R.id.chip_prompt_2, R.id.chip_prompt_3, R.id.chip_prompt_4
        };
        for (int id : quickChipIds) {
            TextView chip = findViewById(id);
            if (chip != null) {
                chip.setOnClickListener(v -> sendMessage(chip.getText().toString()));
            }
        }

        btnSend.setOnClickListener(v -> sendMessage(etInput.getText().toString()));
        etInput.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                sendMessage(etInput.getText().toString());
                return true;
            }
            return false;
        });
    }

    private void sendMessage(String rawText) {
        if (isLoading) return;
        String clean = rawText != null ? rawText.trim() : "";
        if (clean.length() < 2) {
            Toast.makeText(this, "Ketik pertanyaan minimal 2 karakter.", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!AuthPrompt.require(this, "menggunakan Asisten AI pencarian kost")) {
            return;
        }

        List<AssistantSearchRequest.Turn> history = buildHistory();

        messages.add(new ChatItem(true, clean, null));
        adapter.notifyItemInserted(messages.size() - 1);
        rvMessages.scrollToPosition(messages.size() - 1);
        etInput.setText("");

        setLoading(true);
        AssistantSearchRequest body = new AssistantSearchRequest(
                clean.length() > 400 ? clean.substring(0, 400) : clean,
                history
        );
        assistantService.search(body).enqueue(new Callback<AssistantSearchResponse>() {
            @Override
            public void onResponse(@NonNull Call<AssistantSearchResponse> call,
                                   @NonNull Response<AssistantSearchResponse> response) {
                if (isFinishing()) return;
                setLoading(false);
                if (response.isSuccessful() && response.body() != null) {
                    AssistantSearchResponse data = response.body();
                    String reply = (data.summaryText != null && !data.summaryText.isEmpty())
                            ? data.summaryText
                            : "Berikut beberapa pilihan kost yang cocok untuk Anda.";
                    messages.add(new ChatItem(false, reply, data.items));
                } else if (response.code() == 429) {
                    messages.add(new ChatItem(
                            false,
                            "Batas permintaan Asisten AI tercapai (maks. 12 pertanyaan/menit). Tunggu sebentar lalu coba lagi.",
                            null
                    ));
                } else if (response.code() == 401) {
                    AuthPrompt.require(AssistantAiActivity.this, "menggunakan Asisten AI");
                    return;
                } else {
                    messages.add(new ChatItem(
                            false,
                            "Maaf, Asisten AI gagal memproses permintaan (kode " + response.code() + ").",
                            null
                    ));
                }
                adapter.notifyItemInserted(messages.size() - 1);
                rvMessages.scrollToPosition(messages.size() - 1);
            }

            @Override
            public void onFailure(@NonNull Call<AssistantSearchResponse> call, @NonNull Throwable t) {
                if (isFinishing()) return;
                setLoading(false);
                messages.add(new ChatItem(
                        false,
                        "Koneksi ke server Asisten AI gagal: " + (t.getMessage() != null ? t.getMessage() : "periksa internet."),
                        null
                ));
                adapter.notifyItemInserted(messages.size() - 1);
                rvMessages.scrollToPosition(messages.size() - 1);
            }
        });
    }

    private List<AssistantSearchRequest.Turn> buildHistory() {
        List<AssistantSearchRequest.Turn> list = new ArrayList<>();
        int start = Math.max(1, messages.size() - 6); // skip initial greeting at index 0
        for (int i = start; i < messages.size(); i++) {
            ChatItem item = messages.get(i);
            StringBuilder sb = new StringBuilder(item.text);
            if (!item.isUser && item.items != null && !item.items.isEmpty()) {
                sb.append("\n[Daftar kost sebelumnya: ");
                int lim = Math.min(5, item.items.size());
                for (int j = 0; j < lim; j++) {
                    KostDto k = item.items.get(j);
                    if (j > 0) sb.append("; ");
                    double price = k.harga != null ? k.harga : 0;
                    sb.append(j + 1).append(". ")
                      .append(k.namaKost != null ? k.namaKost : "Kost #" + k.id)
                      .append(" (Rp ").append((long) price).append(")");
                }
                sb.append("]");
            }
            String txt = sb.toString();
            if (txt.length() > 950) txt = txt.substring(0, 950);
            list.add(new AssistantSearchRequest.Turn(item.isUser ? "user" : "assistant", txt));
        }
        return list;
    }

    private void setLoading(boolean loading) {
        isLoading = loading;
        btnSend.setEnabled(!loading);
        btnSend.setAlpha(loading ? 0.5f : 1.0f);
        tvTyping.setVisibility(loading ? View.VISIBLE : View.GONE);
    }

    private class MessageAdapter extends RecyclerView.Adapter<MessageAdapter.VH> {

        class VH extends RecyclerView.ViewHolder {
            final LinearLayout incomingLayout;
            final TextView tvIncoming;
            final LinearLayout cardsContainer;
            final LinearLayout outgoingLayout;
            final TextView tvOutgoing;

            VH(View itemView) {
                super(itemView);
                incomingLayout = itemView.findViewById(R.id.layout_assistant_incoming);
                tvIncoming = itemView.findViewById(R.id.tv_assistant_incoming_text);
                cardsContainer = itemView.findViewById(R.id.layout_assistant_kost_cards);
                outgoingLayout = itemView.findViewById(R.id.layout_assistant_outgoing);
                tvOutgoing = itemView.findViewById(R.id.tv_assistant_outgoing_text);
            }
        }

        @NonNull
        @Override
        public VH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            View v = LayoutInflater.from(parent.getContext())
                    .inflate(R.layout.item_assistant_message, parent, false);
            return new VH(v);
        }

        @Override
        public void onBindViewHolder(@NonNull VH h, int position) {
            ChatItem msg = messages.get(position);
            if (msg.isUser) {
                h.incomingLayout.setVisibility(View.GONE);
                h.outgoingLayout.setVisibility(View.VISIBLE);
                h.tvOutgoing.setText(msg.text);
            } else {
                h.outgoingLayout.setVisibility(View.GONE);
                h.incomingLayout.setVisibility(View.VISIBLE);
                h.tvIncoming.setText(msg.text);
                h.cardsContainer.removeAllViews();
                if (msg.items != null && !msg.items.isEmpty()) {
                    h.cardsContainer.setVisibility(View.VISIBLE);
                    float d = getResources().getDisplayMetrics().density;
                    for (KostDto kost : msg.items) {
                        LinearLayout card = new LinearLayout(AssistantAiActivity.this);
                        card.setOrientation(LinearLayout.VERTICAL);
                        card.setBackgroundResource(R.drawable.bg_auth_card);
                        int pad = (int) (12 * d);
                        card.setPadding(pad, pad, pad, pad);
                        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                                LinearLayout.LayoutParams.MATCH_PARENT,
                                LinearLayout.LayoutParams.WRAP_CONTENT);
                        lp.topMargin = (int) (6 * d);
                        card.setLayoutParams(lp);

                        String tipe = kost.tipeKost != null ? kost.tipeKost : "CAMPUR";
                        String distText = kost.distanceKm != null
                                ? " · " + String.format(java.util.Locale.US, "%.2f km", kost.distanceKm)
                                : "";
                        TextView tvMeta = new TextView(AssistantAiActivity.this);
                        tvMeta.setText(tipe + distText);
                        tvMeta.setTextColor(ContextCompat.getColor(AssistantAiActivity.this, R.color.primary));
                        tvMeta.setTextSize(11f);
                        tvMeta.setTypeface(null, android.graphics.Typeface.BOLD);

                        TextView tvTitle = new TextView(AssistantAiActivity.this);
                        tvTitle.setText(kost.namaKost != null ? kost.namaKost : "Kost #" + kost.id);
                        tvTitle.setTextColor(ContextCompat.getColor(AssistantAiActivity.this, R.color.text_primary));
                        tvTitle.setTextSize(14f);
                        tvTitle.setTypeface(null, android.graphics.Typeface.BOLD);

                        TextView tvAddr = new TextView(AssistantAiActivity.this);
                        tvAddr.setText(kost.alamat != null ? kost.alamat : (kost.kota != null ? kost.kota : "Pekanbaru"));
                        tvAddr.setTextColor(ContextCompat.getColor(AssistantAiActivity.this, R.color.text_secondary));
                        tvAddr.setTextSize(12f);

                        TextView tvPrice = new TextView(AssistantAiActivity.this);
                        double price = kost.harga != null ? kost.harga : 0;
                        tvPrice.setText(price > 0 ? FormatUtil.formatRupiah((long) price) + "/bln" : "Hubungi Pemilik");
                        tvPrice.setTextColor(ContextCompat.getColor(AssistantAiActivity.this, R.color.primary));
                        tvPrice.setTextSize(13f);
                        tvPrice.setTypeface(null, android.graphics.Typeface.BOLD);
                        tvPrice.setPadding(0, (int) (4 * d), 0, 0);

                        card.addView(tvMeta);
                        card.addView(tvTitle);
                        card.addView(tvAddr);
                        card.addView(tvPrice);

                        card.setOnClickListener(v -> {
                            if (kost.id != null && !kost.id.isEmpty()) {
                                Intent i = new Intent(AssistantAiActivity.this, DetailKostActivity.class);
                                i.putExtra("kost_id", kost.id);
                                startActivity(i);
                            }
                        });
                        h.cardsContainer.addView(card);
                    }
                } else {
                    h.cardsContainer.setVisibility(View.GONE);
                }
            }
        }

        @Override
        public int getItemCount() {
            return messages.size();
        }
    }
}
