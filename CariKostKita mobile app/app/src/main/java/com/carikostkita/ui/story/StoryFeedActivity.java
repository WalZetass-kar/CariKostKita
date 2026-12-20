package com.carikostkita.ui.story;

import android.content.Context;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import com.carikostkita.R;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.repository.VerificationRepository;
import com.carikostkita.ui.adapter.StoryFeedAdapter;
import com.carikostkita.util.ImageLoaderUtil;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur L (Ihwal): Layar penuh Feed Cerita Anak Kost (postingan, suka, komentar, lapor/hapus). */
public class StoryFeedActivity extends AppCompatActivity implements StoryFeedAdapter.OnStoryActionListener {

    private static final String[] CATEGORY_CODES = {"SEHARI_HARI", "INFO_SEKITAR", "TIPS_KOST", "CURHAT"};
    private static final String[] CATEGORY_LABELS = {"Sehari-hari", "Info Sekitar", "Tips Kost", "Curhat Kost"};

    private SwipeRefreshLayout swipeRefresh;
    private EditText etContent;
    private EditText etArea;
    private Spinner spCategory;
    private ImageView ivComposePreview;
    private MaterialButton btnPickPhoto;
    private MaterialButton btnSubmit;
    private TextView tvEmpty;
    private RecyclerView rvFeed;

    private MaterialButton btnFilterAll;
    private MaterialButton btnFilterDaily;
    private MaterialButton btnFilterInfo;
    private MaterialButton btnFilterTips;

    private StoryFeedAdapter adapter;
    private String selectedFilterCategory = null;
    private String uploadedImageUrl = null;

    private final ActivityResultLauncher<String> photoPickerLauncher =
            registerForActivityResult(new ActivityResultContracts.GetContent(), this::handlePickedPhoto);

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_story_feed);

        ImageButton btnBack = findViewById(R.id.btn_stories_back);
        if (btnBack != null) btnBack.setOnClickListener(v -> finish());

        swipeRefresh = findViewById(R.id.swipe_stories);
        etContent = findViewById(R.id.et_story_content);
        etArea = findViewById(R.id.et_story_area);
        spCategory = findViewById(R.id.sp_story_category);
        ivComposePreview = findViewById(R.id.iv_story_compose_preview);
        btnPickPhoto = findViewById(R.id.btn_story_pick_photo);
        btnSubmit = findViewById(R.id.btn_story_submit);
        tvEmpty = findViewById(R.id.tv_stories_empty);
        rvFeed = findViewById(R.id.rv_stories_feed);

        btnFilterAll = findViewById(R.id.btn_filter_story_all);
        btnFilterDaily = findViewById(R.id.btn_filter_story_daily);
        btnFilterInfo = findViewById(R.id.btn_filter_story_info);
        btnFilterTips = findViewById(R.id.btn_filter_story_tips);

        spCategory.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, CATEGORY_LABELS));

        adapter = new StoryFeedAdapter(this);
        rvFeed.setLayoutManager(new LinearLayoutManager(this));
        rvFeed.setNestedScrollingEnabled(false);
        rvFeed.setAdapter(adapter);

        swipeRefresh.setColorSchemeResources(R.color.primary);
        swipeRefresh.setOnRefreshListener(this::loadStories);

        btnPickPhoto.setOnClickListener(v -> photoPickerLauncher.launch("image/*"));
        btnSubmit.setOnClickListener(v -> publishStory());

        btnFilterAll.setOnClickListener(v -> applyFilter(null));
        btnFilterDaily.setOnClickListener(v -> applyFilter("SEHARI_HARI"));
        btnFilterInfo.setOnClickListener(v -> applyFilter("INFO_SEKITAR"));
        btnFilterTips.setOnClickListener(v -> applyFilter("TIPS_KOST"));

        updateFilterChipsUi();
        loadStories();
    }

    private void applyFilter(@Nullable String category) {
        selectedFilterCategory = category;
        updateFilterChipsUi();
        loadStories();
    }

    private void updateFilterChipsUi() {
        styleChip(btnFilterAll, selectedFilterCategory == null);
        styleChip(btnFilterDaily, "SEHARI_HARI".equals(selectedFilterCategory));
        styleChip(btnFilterInfo, "INFO_SEKITAR".equals(selectedFilterCategory));
        styleChip(btnFilterTips, "TIPS_KOST".equals(selectedFilterCategory));
    }

    private void styleChip(MaterialButton btn, boolean active) {
        int primary = ContextCompat.getColor(this, R.color.primary);
        int onPrimary = ContextCompat.getColor(this, R.color.on_primary);
        int surface = ContextCompat.getColor(this, R.color.surface);
        int textPrimary = ContextCompat.getColor(this, R.color.text_primary);
        int border = ContextCompat.getColor(this, R.color.border);
        int dp1 = Math.round(getResources().getDisplayMetrics().density);

        btn.setBackgroundTintList(ColorStateList.valueOf(active ? primary : surface));
        btn.setTextColor(active ? onPrimary : textPrimary);
        btn.setStrokeWidth(active ? 0 : dp1);
        btn.setStrokeColor(ColorStateList.valueOf(active ? primary : border));
    }

    private void handlePickedPhoto(@Nullable Uri uri) {
        if (uri == null) return;
        btnPickPhoto.setEnabled(false);
        btnPickPhoto.setText("Mengunggah...");
        new VerificationRepository(this).upload(uri, "cerita", new DataCallback<String>() {
            @Override
            public void onSuccess(String url) {
                if (isFinishing()) return;
                btnPickPhoto.setEnabled(true);
                btnPickPhoto.setText("Ganti Foto");
                uploadedImageUrl = url;
                ivComposePreview.setVisibility(View.VISIBLE);
                ImageLoaderUtil.loadImage(ivComposePreview, url);
                Toast.makeText(StoryFeedActivity.this, "Foto siap dilampirkan.", Toast.LENGTH_SHORT).show();
            }

            @Override
            public void onError(String message) {
                if (isFinishing()) return;
                btnPickPhoto.setEnabled(true);
                btnPickPhoto.setText("Foto");
                Toast.makeText(StoryFeedActivity.this, message != null ? message : "Gagal unggah foto.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void publishStory() {
        String text = etContent.getText().toString().trim();
        if (text.length() < 3) {
            Toast.makeText(this, "Tuliskan cerita minimal 3 karakter.", Toast.LENGTH_SHORT).show();
            return;
        }
        int catIdx = Math.max(0, Math.min(CATEGORY_CODES.length - 1, spCategory.getSelectedItemPosition()));
        String area = etArea.getText().toString().trim();

        JsonObject body = new JsonObject();
        body.addProperty("content", text);
        body.addProperty("category", CATEGORY_CODES[catIdx]);
        if (!area.isEmpty()) body.addProperty("area_tag", area);
        if (uploadedImageUrl != null && !uploadedImageUrl.isEmpty()) {
            body.addProperty("image_url", uploadedImageUrl);
        }

        btnSubmit.setEnabled(false);
        btnSubmit.setText("Mengirim...");
        SupabaseClient.getInstance().createStoryService().createStory(body)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        btnSubmit.setEnabled(true);
                        btnSubmit.setText("Bagikan Cerita");
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            Toast.makeText(StoryFeedActivity.this, "Gagal membagikan cerita.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        etContent.setText("");
                        etArea.setText("");
                        uploadedImageUrl = null;
                        ivComposePreview.setVisibility(View.GONE);
                        btnPickPhoto.setText("Foto");
                        JsonObject created = response.body().getAsJsonObject("data");
                        adapter.prependStory(created);
                        tvEmpty.setVisibility(View.GONE);
                        Toast.makeText(StoryFeedActivity.this, "Cerita berhasil dibagikan!", Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnSubmit.setEnabled(true);
                        btnSubmit.setText("Bagikan Cerita");
                        Toast.makeText(StoryFeedActivity.this, "Koneksi bermasalah.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private void loadStories() {
        swipeRefresh.setRefreshing(true);
        SupabaseClient.getInstance().createStoryService()
                .listStories(selectedFilterCategory, null, null, 1, 25)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (isFinishing()) return;
                        swipeRefresh.setRefreshing(false);
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            tvEmpty.setVisibility(View.VISIBLE);
                            return;
                        }
                        JsonArray arr = response.body().getAsJsonArray("data");
                        List<JsonObject> list = new ArrayList<>();
                        for (JsonElement el : arr) {
                            if (el.isJsonObject()) list.add(el.getAsJsonObject());
                        }
                        adapter.submitList(list);
                        tvEmpty.setVisibility(list.isEmpty() ? View.VISIBLE : View.GONE);
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        swipeRefresh.setRefreshing(false);
                        tvEmpty.setVisibility(adapter.getItemCount() == 0 ? View.VISIBLE : View.GONE);
                    }
                });
    }

    @Override
    public void onLikeClick(JsonObject story, int position) {
        handleLikeToggle(this, story, position, adapter);
    }

    @Override
    public void onCommentClick(JsonObject story, int position) {
        showCommentsDialog(this, story, position, adapter);
    }

    @Override
    public void onActionClick(JsonObject story, int position) {
        handleMoreAction(this, story, position, adapter);
    }

    /** Helper dipakai bersama oleh StoryFeedActivity dan HomeFragment agar tidak ada duplikasi logika. */
    public static void handleLikeToggle(
            Context ctx, JsonObject story, int position, StoryFeedAdapter adapter) {
        if (story == null || !story.has("id")) return;
        long storyId = story.get("id").getAsLong();
        SupabaseClient.getInstance().createStoryService().toggleLike(storyId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (!response.isSuccessful() || response.body() == null) return;
                        JsonObject b = response.body();
                        if (b.has("is_liked_by_me")) {
                            story.addProperty("is_liked_by_me", b.get("is_liked_by_me").getAsBoolean());
                        }
                        if (b.has("likes_count")) {
                            story.addProperty("likes_count", b.get("likes_count").getAsInt());
                        }
                        adapter.updateItem(position, story);
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        Toast.makeText(ctx, "Gagal memperbarui suka.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    public static void showCommentsDialog(
            Context ctx, JsonObject story, int position, StoryFeedAdapter adapter) {
        if (story == null || !story.has("id")) return;
        long storyId = story.get("id").getAsLong();
        float d = ctx.getResources().getDisplayMetrics().density;
        int pad = Math.round(16 * d);

        LinearLayout root = new LinearLayout(ctx);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, Math.round(8 * d), pad, Math.round(8 * d));

        ScrollView scroll = new ScrollView(ctx);
        scroll.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.round(250 * d)));
        LinearLayout listBox = new LinearLayout(ctx);
        listBox.setOrientation(LinearLayout.VERTICAL);
        TextView tvLoading = new TextView(ctx);
        tvLoading.setText("Memuat komentar...");
        tvLoading.setTextColor(ContextCompat.getColor(ctx, R.color.text_muted));
        listBox.addView(tvLoading);
        scroll.addView(listBox);

        EditText etReply = new EditText(ctx);
        etReply.setHint("Tulis komentar kamu...");
        etReply.setMaxLines(3);
        LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rp.topMargin = Math.round(10 * d);
        etReply.setLayoutParams(rp);

        root.addView(scroll);
        root.addView(etReply);

        AlertDialog dialog = new MaterialAlertDialogBuilder(ctx)
                .setTitle("Komentar Cerita")
                .setView(root)
                .setNegativeButton("Tutup", null)
                .setPositiveButton("Kirim", null)
                .create();

        dialog.setOnShowListener(dlg -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String msg = etReply.getText().toString().trim();
            if (msg.isEmpty()) return;
            JsonObject body = new JsonObject();
            body.addProperty("content", msg);
            v.setEnabled(false);
            SupabaseClient.getInstance().createStoryService().createComment(storyId, body)
                    .enqueue(new Callback<JsonObject>() {
                        @Override
                        public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                            v.setEnabled(true);
                            if (!response.isSuccessful() || response.body() == null) {
                                Toast.makeText(ctx, "Gagal mengirim komentar.", Toast.LENGTH_SHORT).show();
                                return;
                            }
                            etReply.setText("");
                            if (response.body().has("comments_count")) {
                                story.addProperty("comments_count", response.body().get("comments_count").getAsInt());
                                adapter.updateItem(position, story);
                            }
                            if (response.body().has("data") && response.body().get("data").isJsonObject()) {
                                if (listBox.getChildCount() == 1 && listBox.getChildAt(0) instanceof TextView
                                        && ((TextView) listBox.getChildAt(0)).getText().toString().contains("Belum ada")) {
                                    listBox.removeAllViews();
                                }
                                appendCommentRow(ctx, listBox, response.body().getAsJsonObject("data"), d);
                            }
                        }

                        @Override
                        public void onFailure(Call<JsonObject> call, Throwable t) {
                            v.setEnabled(true);
                            Toast.makeText(ctx, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                        }
                    });
        }));

        SupabaseClient.getInstance().createStoryService().listComments(storyId, 1, 30)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        listBox.removeAllViews();
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            TextView tvErr = new TextView(ctx);
                            tvErr.setText("Belum ada komentar.");
                            listBox.addView(tvErr);
                            return;
                        }
                        JsonArray arr = response.body().getAsJsonArray("data");
                        if (arr.size() == 0) {
                            TextView tvNone = new TextView(ctx);
                            tvNone.setText("Belum ada komentar. Jadilah yang pertama membalas!");
                            tvNone.setTextColor(ContextCompat.getColor(ctx, R.color.text_muted));
                            listBox.addView(tvNone);
                            return;
                        }
                        for (JsonElement el : arr) {
                            if (el.isJsonObject()) appendCommentRow(ctx, listBox, el.getAsJsonObject(), d);
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        listBox.removeAllViews();
                        TextView tvErr = new TextView(ctx);
                        tvErr.setText("Gagal memuat komentar.");
                        listBox.addView(tvErr);
                    }
                });

        dialog.show();
    }

    private static void appendCommentRow(Context ctx, LinearLayout box, JsonObject cm, float d) {
        LinearLayout item = new LinearLayout(ctx);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setBackgroundColor(ContextCompat.getColor(ctx, R.color.surface_variant));
        int p = Math.round(10 * d);
        item.setPadding(p, p, p, p);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = Math.round(6 * d);
        item.setLayoutParams(lp);

        TextView tvAuthor = new TextView(ctx);
        String name = cm.has("author_name") && !cm.get("author_name").isJsonNull()
                ? cm.get("author_name").getAsString() : "Penghuni";
        tvAuthor.setText(name);
        tvAuthor.setTextSize(12f);
        tvAuthor.setTypeface(null, android.graphics.Typeface.BOLD);
        tvAuthor.setTextColor(ContextCompat.getColor(ctx, R.color.text_primary));

        TextView tvBody = new TextView(ctx);
        String body = cm.has("content") && !cm.get("content").isJsonNull() ? cm.get("content").getAsString() : "";
        tvBody.setText(body);
        tvBody.setTextSize(12.5f);
        tvBody.setTextColor(ContextCompat.getColor(ctx, R.color.text_secondary));

        item.addView(tvAuthor);
        item.addView(tvBody);
        box.addView(item);
    }

    public static void showPhotoLightbox(Context ctx, String imageUrl, String caption) {
        float d = ctx.getResources().getDisplayMetrics().density;
        LinearLayout container = new LinearLayout(ctx);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setBackgroundColor(android.graphics.Color.parseColor("#140304"));
        int pad = Math.round(14 * d);
        container.setPadding(pad, pad, pad, pad);

        ImageView iv = new ImageView(ctx);
        iv.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.round(380 * d)));
        iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
        ImageLoaderUtil.loadImage(iv, imageUrl);

        TextView tvCap = new TextView(ctx);
        tvCap.setText(caption);
        tvCap.setTextColor(android.graphics.Color.parseColor("#E8DFD5"));
        tvCap.setTextSize(12.5f);
        tvCap.setPadding(0, Math.round(10 * d), 0, 0);
        tvCap.setMaxLines(3);

        container.addView(iv);
        container.addView(tvCap);

        new MaterialAlertDialogBuilder(ctx)
                .setView(container)
                .setPositiveButton("Tutup", null)
                .show();
    }

    public static void handleMoreAction(
            Context ctx, JsonObject story, int position, StoryFeedAdapter adapter) {
        if (story == null || !story.has("id")) return;
        long storyId = story.get("id").getAsLong();
        boolean isOwner = story.has("is_owner") && !story.get("is_owner").isJsonNull()
                && story.get("is_owner").getAsBoolean();

        if (isOwner) {
            new MaterialAlertDialogBuilder(ctx)
                    .setTitle("Hapus Cerita?")
                    .setMessage("Cerita ini akan dihapus dari beranda komunitas.")
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Hapus", (dlg, w) -> SupabaseClient.getInstance()
                            .createStoryService()
                            .deleteStory(storyId)
                            .enqueue(new Callback<JsonObject>() {
                                @Override
                                public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                                    if (response.isSuccessful()) {
                                        adapter.removeAt(position);
                                        Toast.makeText(ctx, "Cerita dihapus.", Toast.LENGTH_SHORT).show();
                                    } else {
                                        Toast.makeText(ctx, "Gagal menghapus cerita.", Toast.LENGTH_SHORT).show();
                                    }
                                }

                                @Override
                                public void onFailure(Call<JsonObject> call, Throwable t) {
                                    Toast.makeText(ctx, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                                }
                            }))
                    .show();
        } else {
            EditText etReason = new EditText(ctx);
            etReason.setHint("Alasan laporan (mis. spam / kata kasar)");
            new MaterialAlertDialogBuilder(ctx)
                    .setTitle("Laporkan Cerita")
                    .setView(etReason)
                    .setNegativeButton("Batal", null)
                    .setPositiveButton("Kirim", (dlg, w) -> {
                        String reason = etReason.getText().toString().trim();
                        if (reason.length() < 3) {
                            Toast.makeText(ctx, "Alasan minimal 3 karakter.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        JsonObject body = new JsonObject();
                        body.addProperty("reason", reason);
                        SupabaseClient.getInstance().createStoryService().reportStory(storyId, body)
                                .enqueue(new Callback<JsonObject>() {
                                    @Override
                                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                                        Toast.makeText(ctx,
                                                response.isSuccessful() ? "Laporan diterima Admin." : "Gagal melapor.",
                                                Toast.LENGTH_SHORT).show();
                                    }

                                    @Override
                                    public void onFailure(Call<JsonObject> call, Throwable t) {
                                        Toast.makeText(ctx, "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                                    }
                                });
                    })
                    .show();
        }
    }
}
