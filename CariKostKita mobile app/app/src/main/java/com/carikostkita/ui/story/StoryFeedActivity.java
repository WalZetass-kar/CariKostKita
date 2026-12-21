package com.carikostkita.ui.story;

import android.content.Context;
import android.content.res.ColorStateList;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import com.carikostkita.R;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.ui.adapter.StoryFeedAdapter;
import com.carikostkita.util.ImageLoaderUtil;
import com.carikostkita.util.SessionManager;
import com.carikostkita.util.UserAvatarHelper;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Fitur L (Ihwal): Layar penuh Feed Cerita Anak Kost bergaya Threads/Facebook. */
public class StoryFeedActivity extends AppCompatActivity implements StoryFeedAdapter.OnStoryActionListener {

    private SwipeRefreshLayout swipeRefresh;
    private TextView tvEmpty;
    private RecyclerView rvFeed;

    private MaterialButton btnFilterAll;
    private MaterialButton btnFilterDaily;
    private MaterialButton btnFilterInfo;
    private MaterialButton btnFilterTips;
    private MaterialButton btnFilterCurhat;

    private StoryFeedAdapter adapter;
    private String selectedFilterCategory = null;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_story_feed);

        ImageButton btnBack = findViewById(R.id.btn_stories_back);
        if (btnBack != null) btnBack.setOnClickListener(v -> finish());

        ImageView ivMyAvatar = findViewById(R.id.iv_feed_my_avatar);
        if (ivMyAvatar != null) {
            UserAvatarHelper.loadAvatar(ivMyAvatar, new SessionManager(this).getUserAvatar());
        }

        swipeRefresh = findViewById(R.id.swipe_stories);
        tvEmpty = findViewById(R.id.tv_stories_empty);
        rvFeed = findViewById(R.id.rv_stories_feed);

        btnFilterAll = findViewById(R.id.btn_filter_story_all);
        btnFilterDaily = findViewById(R.id.btn_filter_story_daily);
        btnFilterInfo = findViewById(R.id.btn_filter_story_info);
        btnFilterTips = findViewById(R.id.btn_filter_story_tips);
        btnFilterCurhat = findViewById(R.id.btn_filter_story_curhat);

        adapter = new StoryFeedAdapter(this);
        rvFeed.setLayoutManager(new LinearLayoutManager(this));
        rvFeed.setNestedScrollingEnabled(false);
        rvFeed.setAdapter(adapter);

        swipeRefresh.setColorSchemeResources(R.color.primary);
        swipeRefresh.setOnRefreshListener(this::loadStories);

        View btnComposeBar = findViewById(R.id.btn_feed_compose_bar);
        View btnComposePhoto = findViewById(R.id.btn_feed_compose_photo);
        View btnWriteTop = findViewById(R.id.btn_stories_write_top);
        View.OnClickListener openComposer = v ->
                StoryComposerBottomSheet.newInstance(false).show(getSupportFragmentManager(), "feed_composer");

        if (btnComposeBar != null) btnComposeBar.setOnClickListener(openComposer);
        if (btnWriteTop != null) btnWriteTop.setOnClickListener(openComposer);
        if (btnComposePhoto != null) {
            btnComposePhoto.setOnClickListener(v ->
                    StoryComposerBottomSheet.newInstance(true).show(getSupportFragmentManager(), "feed_composer_photo"));
        }

        getSupportFragmentManager().setFragmentResultListener(
                StoryComposerBottomSheet.REQUEST_KEY,
                this,
                (key, bundle) -> {
                    String raw = bundle.getString(StoryComposerBottomSheet.BUNDLE_STORY_JSON);
                    if (raw == null || raw.isEmpty()) return;
                    try {
                        JsonObject created = JsonParser.parseString(raw).getAsJsonObject();
                        adapter.prependStory(created);
                        tvEmpty.setVisibility(View.GONE);
                    } catch (Exception ignored) {}
                });

        getSupportFragmentManager().setFragmentResultListener(
                StoryCommentsBottomSheet.REQUEST_KEY,
                this,
                (key, bundle) -> {
                    long sid = bundle.getLong(StoryCommentsBottomSheet.BUNDLE_STORY_ID, -1L);
                    int cnt = bundle.getInt(StoryCommentsBottomSheet.BUNDLE_COMMENTS_COUNT, 0);
                    if (sid > 0) adapter.updateCommentsCount(sid, cnt);
                });

        btnFilterAll.setOnClickListener(v -> applyFilter(null));
        btnFilterDaily.setOnClickListener(v -> applyFilter("SEHARI_HARI"));
        btnFilterInfo.setOnClickListener(v -> applyFilter("INFO_SEKITAR"));
        btnFilterTips.setOnClickListener(v -> applyFilter("TIPS_KOST"));
        btnFilterCurhat.setOnClickListener(v -> applyFilter("CURHAT"));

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
        styleChip(btnFilterCurhat, "CURHAT".equals(selectedFilterCategory));
    }

    private void styleChip(MaterialButton btn, boolean active) {
        int primary = ContextCompat.getColor(this, R.color.primary);
        int onPrimary = ContextCompat.getColor(this, R.color.on_primary);
        int surfaceVar = ContextCompat.getColor(this, R.color.surface_variant);
        int textPrimary = ContextCompat.getColor(this, R.color.text_primary);

        btn.setBackgroundTintList(ColorStateList.valueOf(active ? primary : surfaceVar));
        btn.setTextColor(active ? onPrimary : textPrimary);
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
        if (story == null || !story.has("id")) return;
        long sid = story.get("id").getAsLong();
        String author = story.has("author_name") && !story.get("author_name").isJsonNull()
                ? story.get("author_name").getAsString() : "";
        StoryCommentsBottomSheet.newInstance(sid, author)
                .show(getSupportFragmentManager(), "feed_story_comments");
    }

    @Override
    public void onActionClick(JsonObject story, int position) {
        handleMoreAction(this, story, position, adapter);
    }

    /** Optimistic like toggle + rollback jika request gagal. */
    public static void handleLikeToggle(
            Context ctx, JsonObject story, int position, StoryFeedAdapter adapter) {
        if (story == null || !story.has("id") || position < 0) return;
        long storyId = story.get("id").getAsLong();

        final boolean prevLiked = story.has("is_liked_by_me") && !story.get("is_liked_by_me").isJsonNull()
                && story.get("is_liked_by_me").getAsBoolean();
        final int prevLikes = story.has("likes_count") && !story.get("likes_count").isJsonNull()
                ? story.get("likes_count").getAsInt() : 0;

        story.addProperty("is_liked_by_me", !prevLiked);
        story.addProperty("likes_count", Math.max(0, prevLikes + (prevLiked ? -1 : 1)));
        adapter.updateItem(position, story);

        SupabaseClient.getInstance().createStoryService().toggleLike(storyId)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (!response.isSuccessful() || response.body() == null) {
                            story.addProperty("is_liked_by_me", prevLiked);
                            story.addProperty("likes_count", prevLikes);
                            adapter.updateItem(position, story);
                            return;
                        }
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
                        story.addProperty("is_liked_by_me", prevLiked);
                        story.addProperty("likes_count", prevLikes);
                        adapter.updateItem(position, story);
                        Toast.makeText(ctx, "Gagal memperbarui suka.", Toast.LENGTH_SHORT).show();
                    }
                });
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
