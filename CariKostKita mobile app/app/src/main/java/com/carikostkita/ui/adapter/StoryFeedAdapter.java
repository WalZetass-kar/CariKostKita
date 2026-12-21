package com.carikostkita.ui.adapter;

import android.animation.ArgbEvaluator;
import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.GestureDetector;
import android.view.HapticFeedbackConstants;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.OvershootInterpolator;
import android.widget.ImageButton;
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
import com.carikostkita.util.UserAvatarHelper;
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

/** Adapter postingan Cerita Anak Kost bergaya Threads & Facebook (edge-to-edge, optimistic like, double-tap foto). */
public class StoryFeedAdapter extends RecyclerView.Adapter<StoryFeedAdapter.StoryViewHolder> {

    public interface OnStoryActionListener {
        void onLikeClick(JsonObject story, int position);
        void onCommentClick(JsonObject story, int position);
        void onActionClick(JsonObject story, int position);
    }

    private final List<JsonObject> items = new ArrayList<>();
    private final Set<Long> expandedIds = new HashSet<>();
    private final OnStoryActionListener listener;
    private long highlightedStoryId = -1L;

    public StoryFeedAdapter(OnStoryActionListener listener) {
        this.listener = listener;
    }

    public void submitList(List<JsonObject> next) {
        items.clear();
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

    public void updateCommentsCount(long storyId, int newCount) {
        for (int i = 0; i < items.size(); i++) {
            JsonObject obj = items.get(i);
            if (obj.has("id") && obj.get("id").getAsLong() == storyId) {
                obj.addProperty("comments_count", newCount);
                notifyItemChanged(i, "COUNT_REFRESH");
                break;
            }
        }
    }

    public void removeAt(int position) {
        if (position < 0 || position >= items.size()) return;
        items.remove(position);
        notifyItemRemoved(position);
        notifyItemRangeChanged(position, items.size());
    }

    public int getItemCount() {
        return items.size();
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
        animateNewStoryFlash(holder.itemView, items.get(position));
    }

    @Override
    public void onBindViewHolder(@NonNull StoryViewHolder holder, int position, @NonNull List<Object> payloads) {
        if (!payloads.isEmpty()) {
            boolean pulse = "LIKE_PULSE".equals(payloads.get(0));
            holder.bind(items.get(position), listener, expandedIds, pulse);
        } else {
            onBindViewHolder(holder, position);
        }
    }

    private void animateNewStoryFlash(View view, JsonObject item) {
        long sid = item.has("id") ? item.get("id").getAsLong() : -1L;
        if (sid == -1L || sid != highlightedStoryId) return;
        highlightedStoryId = -1L;

        view.setAlpha(0f);
        view.setTranslationY(-16f);
        view.animate()
                .alpha(1f)
                .translationY(0f)
                .setDuration(280)
                .start();

        int highlightBg = ContextCompat.getColor(view.getContext(), R.color.primary_soft);
        int baseBg = ContextCompat.getColor(view.getContext(), R.color.surface);
        ValueAnimator flash = ValueAnimator.ofObject(new ArgbEvaluator(), highlightBg, baseBg);
        flash.setDuration(1200);
        flash.addUpdateListener(anim -> view.setBackgroundColor((int) anim.getAnimatedValue()));
        flash.start();
    }

    public static String formatCompactTime(String iso) {
        if (iso == null || iso.isEmpty()) return "Baru";
        try {
            String normalized = iso.replace("Z", "+0000");
            SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            fmt.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date d = fmt.parse(normalized.substring(0, Math.min(19, normalized.length())));
            if (d == null) return "Baru";
            long sec = Math.max(0L, (System.currentTimeMillis() - d.getTime()) / 1000L);
            if (sec < 60) return "Baru";
            if (sec < 3600) return (sec / 60) + "m";
            if (sec < 86400) return (sec / 3600) + "j";
            return (sec / 86400) + "h";
        } catch (Exception e) {
            return "Baru";
        }
    }

    public static class StoryViewHolder extends RecyclerView.ViewHolder {
        private final TextView tvInitial;
        private final ImageView ivAvatar;
        private final View viewThreadLine;
        private final View tvThreadNode;
        private final TextView tvAuthor;
        private final ImageView ivVerifiedBadge;
        private final TextView tvTime;
        private final TextView btnMore;
        private final TextView tvTopicLine;
        private final TextView tvContent;
        private final TextView tvReadMore;
        private final MaterialCardView cardPhoto;
        private final ImageView ivPhoto;
        private final ImageView ivDoubleTapHeart;
        private final View btnLikeWrap;
        private final ImageView ivLikeIcon;
        private final TextView tvLikeCount;
        private final View btnCommentWrap;
        private final TextView tvCommentCount;
        private final ImageButton btnShareIcon;
        private final TextView tvStatsSummary;

        StoryViewHolder(@NonNull View itemView) {
            super(itemView);
            tvInitial = itemView.findViewById(R.id.tv_story_avatar_initial);
            ivAvatar = itemView.findViewById(R.id.iv_story_avatar);
            viewThreadLine = itemView.findViewById(R.id.view_story_thread_line);
            tvThreadNode = itemView.findViewById(R.id.tv_story_thread_node);
            tvAuthor = itemView.findViewById(R.id.tv_story_author);
            ivVerifiedBadge = itemView.findViewById(R.id.iv_story_verified_badge);
            tvTime = itemView.findViewById(R.id.tv_story_time);
            btnMore = itemView.findViewById(R.id.btn_story_more);
            tvTopicLine = itemView.findViewById(R.id.tv_story_topic_line);
            tvContent = itemView.findViewById(R.id.tv_story_content);
            tvReadMore = itemView.findViewById(R.id.tv_story_read_more);
            cardPhoto = itemView.findViewById(R.id.card_story_photo);
            ivPhoto = itemView.findViewById(R.id.iv_story_photo);
            ivDoubleTapHeart = itemView.findViewById(R.id.iv_story_double_tap_heart);
            btnLikeWrap = itemView.findViewById(R.id.btn_story_like_wrap);
            ivLikeIcon = itemView.findViewById(R.id.iv_story_like_icon);
            tvLikeCount = itemView.findViewById(R.id.tv_story_like_count);
            btnCommentWrap = itemView.findViewById(R.id.btn_story_comment_wrap);
            tvCommentCount = itemView.findViewById(R.id.tv_story_comment_count);
            btnShareIcon = itemView.findViewById(R.id.btn_story_share_icon);
            tvStatsSummary = itemView.findViewById(R.id.tv_story_stats_summary);
        }

        @SuppressLint("ClickableViewAccessibility")
        void bind(
                JsonObject item,
                OnStoryActionListener listener,
                Set<Long> expandedIds,
                boolean animateLikePulse) {
            Context ctx = itemView.getContext();
            long storyId = item.has("id") ? item.get("id").getAsLong() : -1L;
            String author = getStr(item, "author_name", "Penghuni Kost");
            tvAuthor.setText(author);

            String avatarUrl = getStr(item, "author_avatar_url", "");
            if (!avatarUrl.isEmpty()) {
                ivAvatar.setVisibility(View.VISIBLE);
                tvInitial.setVisibility(View.GONE);
                UserAvatarHelper.loadAvatar(ivAvatar, avatarUrl);
            } else {
                ivAvatar.setVisibility(View.GONE);
                tvInitial.setVisibility(View.VISIBLE);
                tvInitial.setText(initialsOf(author));
            }

            String role = getStr(item, "author_role", "user").toLowerCase(Locale.ROOT);
            boolean showVerified = "pemilik".equals(role) || "admin".equals(role)
                    || "developer".equals(role) || "super_admin".equals(role);
            ivVerifiedBadge.setVisibility(showVerified ? View.VISIBLE : View.GONE);

            tvTime.setText(formatCompactTime(getStr(item, "created_at", "")));

            String catLabel = labelCategory(getStr(item, "category", "SEHARI_HARI"));
            String area = getStr(item, "area_tag", "");
            String kostName = getStr(item, "kost_name", "");
            StringBuilder topic = new StringBuilder(catLabel);
            if (!area.isEmpty()) topic.append("  •  ").append(area);
            if (!kostName.isEmpty()) topic.append("  •  ").append(kostName);
            tvTopicLine.setText(topic.toString());

            String content = getStr(item, "content", "");
            tvContent.setText(content);
            boolean isLong = content.length() > 210 || content.split("\n").length > 5;
            boolean isExpanded = expandedIds.contains(storyId);
            tvContent.setMaxLines(isExpanded ? Integer.MAX_VALUE : 5);
            tvReadMore.setVisibility(isLong ? View.VISIBLE : View.GONE);
            tvReadMore.setText(isExpanded ? "Ringkas" : "Selengkapnya");
            tvReadMore.setOnClickListener(v -> {
                if (expandedIds.contains(storyId)) expandedIds.remove(storyId);
                else expandedIds.add(storyId);
                boolean nowExp = expandedIds.contains(storyId);
                tvContent.setMaxLines(nowExp ? Integer.MAX_VALUE : 5);
                tvReadMore.setText(nowExp ? "Ringkas" : "Selengkapnya");
            });

            int likes = item.has("likes_count") && !item.get("likes_count").isJsonNull()
                    ? item.get("likes_count").getAsInt() : 0;
            int comments = item.has("comments_count") && !item.get("comments_count").isJsonNull()
                    ? item.get("comments_count").getAsInt() : 0;
            boolean liked = item.has("is_liked_by_me") && !item.get("is_liked_by_me").isJsonNull()
                    && item.get("is_liked_by_me").getAsBoolean();

            boolean hasReplies = comments > 0;
            viewThreadLine.setVisibility(hasReplies ? View.VISIBLE : View.GONE);
            tvThreadNode.setVisibility(hasReplies ? View.VISIBLE : View.GONE);

            String imageUrl = getStr(item, "image_url", "");
            if (imageUrl.isEmpty()) {
                cardPhoto.setVisibility(View.GONE);
            } else {
                cardPhoto.setVisibility(View.VISIBLE);
                ivDoubleTapHeart.setAlpha(0f);
                ImageLoaderUtil.loadImage(ivPhoto, imageUrl);
                GestureDetector detector = new GestureDetector(ctx, new GestureDetector.SimpleOnGestureListener() {
                    @Override
                    public boolean onDown(@NonNull MotionEvent e) {
                        return true;
                    }

                    @Override
                    public boolean onSingleTapConfirmed(@NonNull MotionEvent e) {
                        StoryFeedActivity.showPhotoLightbox(ctx, imageUrl, author + ": " + content);
                        return true;
                    }

                    @Override
                    public boolean onDoubleTap(@NonNull MotionEvent e) {
                        playPhotoHeartBurst(ivDoubleTapHeart);
                        cardPhoto.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                        boolean currentlyLiked = item.has("is_liked_by_me")
                                && !item.get("is_liked_by_me").isJsonNull()
                                && item.get("is_liked_by_me").getAsBoolean();
                        if (!currentlyLiked && listener != null) {
                            listener.onLikeClick(item, getAdapterPosition());
                        }
                        return true;
                    }
                });
                ivPhoto.setOnTouchListener((v, event) -> detector.onTouchEvent(event));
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

            int primary = ContextCompat.getColor(ctx, R.color.primary);
            int secondary = ContextCompat.getColor(ctx, R.color.text_secondary);

            ivLikeIcon.setImageResource(liked ? R.drawable.ic_threads_heart_filled : R.drawable.ic_threads_heart_outline);
            tvLikeCount.setVisibility(likes > 0 ? View.VISIBLE : View.GONE);
            tvLikeCount.setText(String.valueOf(likes));
            tvLikeCount.setTextColor(liked ? primary : secondary);

            tvCommentCount.setVisibility(comments > 0 ? View.VISIBLE : View.GONE);
            tvCommentCount.setText(String.valueOf(comments));

            if (animateLikePulse && liked) {
                ivLikeIcon.setScaleX(0.75f);
                ivLikeIcon.setScaleY(0.75f);
                ivLikeIcon.animate()
                        .scaleX(1.22f)
                        .scaleY(1.22f)
                        .setDuration(170)
                        .setInterpolator(new OvershootInterpolator(2.6f))
                        .withEndAction(() -> ivLikeIcon.animate().scaleX(1f).scaleY(1f).setDuration(110).start())
                        .start();
            }

            btnLikeWrap.setOnClickListener(v -> {
                v.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
                ivLikeIcon.animate().scaleX(0.84f).scaleY(0.84f).setDuration(70)
                        .withEndAction(() -> ivLikeIcon.animate().scaleX(1f).scaleY(1f).setDuration(110).start())
                        .start();
                if (listener != null) listener.onLikeClick(item, getAdapterPosition());
            });

            View.OnClickListener openComments = v -> {
                if (listener != null) listener.onCommentClick(item, getAdapterPosition());
            };
            btnCommentWrap.setOnClickListener(openComments);

            if (comments > 0 || likes > 0) {
                tvStatsSummary.setVisibility(View.VISIBLE);
                List<String> parts = new ArrayList<>();
                if (comments > 0) parts.add(comments + " balasan");
                if (likes > 0) parts.add(likes + " suka");
                tvStatsSummary.setText(String.join("  ·  ", parts));
                tvStatsSummary.setOnClickListener(openComments);
            } else {
                tvStatsSummary.setVisibility(View.GONE);
            }

            btnShareIcon.setOnClickListener(v -> {
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("text/plain");
                shareIntent.putExtra(Intent.EXTRA_TEXT, author + " di Cerita Anak Kost CariKostKita:\n\"" + content + "\"\nhttps://carikostkita.my.id/app/cerita");
                ctx.startActivity(Intent.createChooser(shareIntent, "Bagikan Cerita Anak Kost"));
            });
        }

        private static void playPhotoHeartBurst(ImageView heart) {
            heart.animate().cancel();
            heart.setAlpha(0f);
            heart.setScaleX(0.45f);
            heart.setScaleY(0.45f);
            heart.animate()
                    .alpha(0.95f)
                    .scaleX(1.15f)
                    .scaleY(1.15f)
                    .setDuration(190)
                    .setInterpolator(new OvershootInterpolator(2.0f))
                    .withEndAction(() -> heart.animate()
                            .alpha(0f)
                            .scaleX(1.35f)
                            .scaleY(1.35f)
                            .setStartDelay(220)
                            .setDuration(220)
                            .start())
                    .start();
        }

        private static void copyText(Context ctx, String text) {
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("Cerita Anak Kost", text));
                Toast.makeText(ctx, "Teks cerita disalin.", Toast.LENGTH_SHORT).show();
            }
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
    }
}
