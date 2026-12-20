package com.carikostkita.ui.adapter;

import android.animation.ArgbEvaluator;
import android.animation.ValueAnimator;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.DecelerateInterpolator;
import android.view.animation.OvershootInterpolator;
import android.widget.ImageView;
import android.widget.PopupMenu;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;
import com.carikostkita.R;
import com.carikostkita.ui.story.StoryFeedActivity;
import com.carikostkita.util.ImageLoaderUtil;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.gson.JsonObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;

/** Adapter kartu postingan Cerita Anak Kost bergaya sosial dengan animasi & lightbox foto. */
public class StoryFeedAdapter extends RecyclerView.Adapter<StoryFeedAdapter.StoryViewHolder> {

    public interface OnStoryActionListener {
        void onLikeClick(JsonObject story, int position);
        void onCommentClick(JsonObject story, int position);
        void onActionClick(JsonObject story, int position);
    }

    private final List<JsonObject> items = new ArrayList<>();
    private final Set<Long> expandedIds = new HashSet<>();
    private final OnStoryActionListener listener;
    private int lastAnimatedPos = -1;
    private long highlightedStoryId = -1L;

    public StoryFeedAdapter(OnStoryActionListener listener) {
        this.listener = listener;
    }

    public void submitList(List<JsonObject> next) {
        items.clear();
        lastAnimatedPos = -1;
        if (next != null) items.addAll(next);
        notifyDataSetChanged();
    }

    public void prependStory(JsonObject story) {
        if (story == null) return;
        highlightedStoryId = story.has("id") ? story.get("id").getAsLong() : -1L;
        items.add(0, story);
        notifyItemInserted(0);
    }

    public void updateItem(int position, JsonObject updated) {
        if (position < 0 || position >= items.size() || updated == null) return;
        items.set(position, updated);
        notifyItemChanged(position, "LIKE_PULSE");
    }

    public void removeAt(int position) {
        if (position < 0 || position >= items.size()) return;
        items.remove(position);
        notifyItemRemoved(position);
        notifyItemRangeChanged(position, items.size());
    }

    public List<JsonObject> getItems() {
        return items;
    }

    @NonNull
    @Override
    public StoryViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        View view = LayoutInflater.from(parent.getContext()).inflate(R.layout.item_story_post, parent, false);
        return new StoryViewHolder(view);
    }

    @Override
    public void onBindViewHolder(@NonNull StoryViewHolder holder, int position) {
        holder.bind(items.get(position), listener, expandedIds, false);
        animateCardEntrance(holder.itemView, items.get(position), position);
    }

    @Override
    public void onBindViewHolder(@NonNull StoryViewHolder holder, int position, @NonNull List<Object> payloads) {
        if (!payloads.isEmpty() && "LIKE_PULSE".equals(payloads.get(0))) {
            holder.bind(items.get(position), listener, expandedIds, true);
        } else {
            onBindViewHolder(holder, position);
        }
    }

    private void animateCardEntrance(View view, JsonObject item, int position) {
        long sid = item.has("id") ? item.get("id").getAsLong() : -1L;
        if (sid != -1L && sid == highlightedStoryId && view instanceof MaterialCardView) {
            highlightedStoryId = -1L;
            MaterialCardView card = (MaterialCardView) view;
            card.setAlpha(0f);
            card.setScaleX(0.95f);
            card.setScaleY(0.95f);
            card.setTranslationY(-18f);
            card.animate()
                    .alpha(1f)
                    .scaleX(1f)
                    .scaleY(1f)
                    .translationY(0f)
                    .setDuration(320)
                    .setInterpolator(new OvershootInterpolator(1.05f))
                    .start();

            int gold = Color.parseColor("#E8C589");
            int border = ContextCompat.getColor(view.getContext(), R.color.border);
            ValueAnimator glow = ValueAnimator.ofObject(new ArgbEvaluator(), gold, border);
            glow.setDuration(1400);
            glow.addUpdateListener(anim -> card.setStrokeColor((int) anim.getAnimatedValue()));
            glow.start();
            return;
        }

        if (position > lastAnimatedPos) {
            lastAnimatedPos = position;
            view.setAlpha(0f);
            view.setTranslationY(24f);
            view.setScaleX(0.98f);
            view.setScaleY(0.98f);
            view.animate()
                    .alpha(1f)
                    .translationY(0f)
                    .scaleX(1f)
                    .scaleY(1f)
                    .setDuration(260)
                    .setStartDelay(Math.min(position, 4) * 45L)
                    .setInterpolator(new DecelerateInterpolator(1.6f))
                    .start();
        }
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    public static class StoryViewHolder extends RecyclerView.ViewHolder {
        private final TextView tvInitial;
        private final TextView tvAuthor;
        private final TextView tvMeta;
        private final TextView tvCategory;
        private final TextView btnMore;
        private final TextView tvArea;
        private final TextView tvContent;
        private final TextView tvReadMore;
        private final MaterialCardView cardPhoto;
        private final ImageView ivPhoto;
        private final View layoutStatsRow;
        private final View layoutLikesBadge;
        private final TextView tvLikeSummary;
        private final TextView tvCommentSummary;
        private final MaterialButton btnLike;
        private final MaterialButton btnComment;
        private final MaterialButton btnShare;

        StoryViewHolder(@NonNull View itemView) {
            super(itemView);
            tvInitial = itemView.findViewById(R.id.tv_story_avatar_initial);
            tvAuthor = itemView.findViewById(R.id.tv_story_author);
            tvMeta = itemView.findViewById(R.id.tv_story_meta);
            tvCategory = itemView.findViewById(R.id.tv_story_category);
            btnMore = itemView.findViewById(R.id.btn_story_more);
            tvArea = itemView.findViewById(R.id.tv_story_area);
            tvContent = itemView.findViewById(R.id.tv_story_content);
            tvReadMore = itemView.findViewById(R.id.tv_story_read_more);
            cardPhoto = itemView.findViewById(R.id.card_story_photo);
            ivPhoto = itemView.findViewById(R.id.iv_story_photo);
            layoutStatsRow = itemView.findViewById(R.id.layout_story_stats_row);
            layoutLikesBadge = itemView.findViewById(R.id.layout_story_likes_badge);
            tvLikeSummary = itemView.findViewById(R.id.tv_story_like_summary);
            tvCommentSummary = itemView.findViewById(R.id.tv_story_comment_summary);
            btnLike = itemView.findViewById(R.id.btn_story_like);
            btnComment = itemView.findViewById(R.id.btn_story_comment);
            btnShare = itemView.findViewById(R.id.btn_story_share);
        }

        void bind(
                JsonObject item,
                OnStoryActionListener listener,
                Set<Long> expandedIds,
                boolean animateLikePulse) {
            Context ctx = itemView.getContext();
            long storyId = item.has("id") ? item.get("id").getAsLong() : -1L;
            String author = getStr(item, "author_name", "Penghuni Kost");
            tvAuthor.setText(author);
            tvInitial.setText(initialsOf(author));

            String createdAt = getStr(item, "created_at", "");
            String kostName = getStr(item, "kost_name", "");
            String timeText = formatRelative(createdAt);
            tvMeta.setText(timeText + " • " + (kostName.isEmpty() ? "Komunitas Kost" : "di " + kostName));

            tvCategory.setText(labelCategory(getStr(item, "category", "SEHARI_HARI")));

            String area = getStr(item, "area_tag", "");
            if (area.isEmpty()) {
                tvArea.setVisibility(View.GONE);
            } else {
                tvArea.setVisibility(View.VISIBLE);
                tvArea.setText("Area: " + area);
            }

            String content = getStr(item, "content", "");
            tvContent.setText(content);
            boolean isLong = content.length() > 190 || content.split("\n").length > 4;
            boolean isExpanded = expandedIds.contains(storyId);
            tvContent.setMaxLines(isExpanded ? Integer.MAX_VALUE : 4);
            tvReadMore.setVisibility(isLong ? View.VISIBLE : View.GONE);
            tvReadMore.setText(isExpanded ? "Sembunyikan" : "Lihat selengkapnya");
            tvReadMore.setOnClickListener(v -> {
                if (expandedIds.contains(storyId)) expandedIds.remove(storyId);
                else expandedIds.add(storyId);
                boolean nowExp = expandedIds.contains(storyId);
                tvContent.setMaxLines(nowExp ? Integer.MAX_VALUE : 4);
                tvReadMore.setText(nowExp ? "Sembunyikan" : "Lihat selengkapnya");
            });

            String imageUrl = getStr(item, "image_url", "");
            if (imageUrl.isEmpty()) {
                cardPhoto.setVisibility(View.GONE);
            } else {
                cardPhoto.setVisibility(View.VISIBLE);
                ImageLoaderUtil.loadImage(ivPhoto, imageUrl);
                cardPhoto.setOnClickListener(v -> StoryFeedActivity.showPhotoLightbox(ctx, imageUrl, author + ": " + content));
            }

            boolean isOwner = item.has("is_owner") && !item.get("is_owner").isJsonNull()
                    && item.get("is_owner").getAsBoolean();
            btnMore.setOnClickListener(v -> {
                PopupMenu popup = new PopupMenu(ctx, btnMore);
                popup.getMenu().add(0, 1, 0, "Salin Teks Cerita");
                popup.getMenu().add(0, 2, 1, isOwner ? "Hapus Cerita" : "Laporkan Cerita");
                popup.setOnMenuItemClickListener(menuItem -> {
                    if (menuItem.getItemId() == 1) {
                        copyText(ctx, content);
                        return true;
                    }
                    if (listener != null) listener.onActionClick(item, getAdapterPosition());
                    return true;
                });
                popup.show();
            });

            boolean liked = item.has("is_liked_by_me") && !item.get("is_liked_by_me").isJsonNull()
                    && item.get("is_liked_by_me").getAsBoolean();
            int likes = item.has("likes_count") && !item.get("likes_count").isJsonNull()
                    ? item.get("likes_count").getAsInt() : 0;
            int comments = item.has("comments_count") && !item.get("comments_count").isJsonNull()
                    ? item.get("comments_count").getAsInt() : 0;

            if (likes > 0 || comments > 0) {
                layoutStatsRow.setVisibility(View.VISIBLE);
                layoutLikesBadge.setVisibility(likes > 0 ? View.VISIBLE : View.INVISIBLE);
                tvLikeSummary.setText(formatLikeSummary(liked, likes));
                tvCommentSummary.setVisibility(comments > 0 ? View.VISIBLE : View.GONE);
                tvCommentSummary.setText(comments + " komentar");
                tvCommentSummary.setOnClickListener(v -> {
                    if (listener != null) listener.onCommentClick(item, getAdapterPosition());
                });
            } else {
                layoutStatsRow.setVisibility(View.GONE);
            }

            int primary = ContextCompat.getColor(ctx, R.color.primary);
            int primarySoft = ContextCompat.getColor(ctx, R.color.primary_soft);
            int surface = ContextCompat.getColor(ctx, R.color.surface);
            int secondary = ContextCompat.getColor(ctx, R.color.text_secondary);

            btnLike.setText("Suka");
            btnLike.setIconResource(liked ? R.drawable.ic_heart_filled : R.drawable.ic_heart_outline);
            btnLike.setBackgroundTintList(ColorStateList.valueOf(liked ? primarySoft : surface));
            btnLike.setTextColor(liked ? primary : secondary);
            btnLike.setIconTint(ColorStateList.valueOf(liked ? primary : secondary));

            if (animateLikePulse && liked) {
                btnLike.setScaleX(0.92f);
                btnLike.setScaleY(0.92f);
                btnLike.setRotation(-6f);
                btnLike.animate()
                        .scaleX(1.06f)
                        .scaleY(1.06f)
                        .rotation(0f)
                        .setDuration(180)
                        .setInterpolator(new OvershootInterpolator(2.2f))
                        .withEndAction(() -> btnLike.animate().scaleX(1f).scaleY(1f).setDuration(110).start())
                        .start();
            }

            btnLike.setOnClickListener(v -> {
                v.animate().scaleX(0.93f).scaleY(0.93f).setDuration(70)
                        .withEndAction(() -> v.animate().scaleX(1f).scaleY(1f).setDuration(100).start())
                        .start();
                if (listener != null) listener.onLikeClick(item, getAdapterPosition());
            });
            btnComment.setOnClickListener(v -> {
                v.animate().scaleX(0.94f).scaleY(0.94f).setDuration(70)
                        .withEndAction(() -> v.animate().scaleX(1f).scaleY(1f).setDuration(100).start())
                        .start();
                if (listener != null) listener.onCommentClick(item, getAdapterPosition());
            });
            btnShare.setOnClickListener(v -> {
                v.animate().scaleX(0.94f).scaleY(0.94f).setDuration(70)
                        .withEndAction(() -> v.animate().scaleX(1f).scaleY(1f).setDuration(100).start())
                        .start();
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("text/plain");
                shareIntent.putExtra(Intent.EXTRA_TEXT, author + " di Cerita Anak Kost CariKostKita:\n\"" + content + "\"\nhttps://carikostkita.my.id/app/cerita");
                ctx.startActivity(Intent.createChooser(shareIntent, "Bagikan Cerita Anak Kost"));
            });
        }

        private static void copyText(Context ctx, String text) {
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("Cerita Anak Kost", text));
                Toast.makeText(ctx, "Teks cerita disalin.", Toast.LENGTH_SHORT).show();
            }
        }

        private static String formatLikeSummary(boolean likedByMe, int count) {
            if (count <= 0) return "";
            if (likedByMe) {
                return count == 1 ? "Kamu menyukai ini" : "Kamu & " + (count - 1) + " lainnya";
            }
            return count + " orang menyukai";
        }

        private static String getStr(JsonObject obj, String key, String fallback) {
            return obj.has(key) && !obj.get(key).isJsonNull() ? obj.get(key).getAsString().trim() : fallback;
        }

        private static String initialsOf(String name) {
            String clean = name == null ? "P" : name.trim();
            if (clean.isEmpty()) return "P";
            String[] parts = clean.split("\\s+");
            if (parts.length >= 2) {
                return (parts[0].substring(0, 1) + parts[1].substring(0, 1)).toUpperCase(Locale.ROOT);
            }
            return clean.substring(0, Math.min(2, clean.length())).toUpperCase(Locale.ROOT);
        }

        private static String labelCategory(String code) {
            switch (code) {
                case "INFO_SEKITAR": return "Info Sekitar";
                case "TIPS_KOST": return "Tips Kost";
                case "CURHAT": return "Curhat Kost";
                default: return "Sehari-hari";
            }
        }

        private static String formatRelative(String iso) {
            if (iso == null || iso.isEmpty()) return "Baru saja";
            try {
                String normalized = iso.replace("Z", "+0000");
                SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
                fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = fmt.parse(normalized.substring(0, Math.min(19, normalized.length())));
                if (d == null) return "Baru saja";
                long sec = Math.max(0L, (System.currentTimeMillis() - d.getTime()) / 1000L);
                if (sec < 60) return "Baru saja";
                if (sec < 3600) return (sec / 60) + " mnt lalu";
                if (sec < 86400) return (sec / 3600) + " jam lalu";
                return (sec / 86400) + " hari lalu";
            } catch (Exception e) {
                return "Baru saja";
            }
        }
    }
}
