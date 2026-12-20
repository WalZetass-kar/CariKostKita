package com.carikostkita.ui.adapter;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;
import com.carikostkita.R;
import com.carikostkita.util.ImageLoaderUtil;
import com.google.android.material.button.MaterialButton;
import com.google.gson.JsonObject;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/** Adapter kartu postingan Cerita Anak Kost (dipakai di Beranda dan StoryFeedActivity). */
public class StoryFeedAdapter extends RecyclerView.Adapter<StoryFeedAdapter.StoryViewHolder> {

    public interface OnStoryActionListener {
        void onLikeClick(JsonObject story, int position);
        void onCommentClick(JsonObject story, int position);
        void onActionClick(JsonObject story, int position);
    }

    private final List<JsonObject> items = new ArrayList<>();
    private final OnStoryActionListener listener;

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
        items.add(0, story);
        notifyItemInserted(0);
    }

    public void updateItem(int position, JsonObject updated) {
        if (position < 0 || position >= items.size() || updated == null) return;
        items.set(position, updated);
        notifyItemChanged(position);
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
        holder.bind(items.get(position), listener, position);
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
        private final ImageButton btnMore;
        private final TextView tvArea;
        private final TextView tvContent;
        private final ImageView ivPhoto;
        private final MaterialButton btnLike;
        private final MaterialButton btnComment;

        StoryViewHolder(@NonNull View itemView) {
            super(itemView);
            tvInitial = itemView.findViewById(R.id.tv_story_avatar_initial);
            tvAuthor = itemView.findViewById(R.id.tv_story_author);
            tvMeta = itemView.findViewById(R.id.tv_story_meta);
            tvCategory = itemView.findViewById(R.id.tv_story_category);
            btnMore = itemView.findViewById(R.id.btn_story_more);
            tvArea = itemView.findViewById(R.id.tv_story_area);
            tvContent = itemView.findViewById(R.id.tv_story_content);
            ivPhoto = itemView.findViewById(R.id.iv_story_photo);
            btnLike = itemView.findViewById(R.id.btn_story_like);
            btnComment = itemView.findViewById(R.id.btn_story_comment);
        }

        void bind(JsonObject item, OnStoryActionListener listener, int position) {
            Context ctx = itemView.getContext();
            String author = getStr(item, "author_name", "Penghuni Kost");
            tvAuthor.setText(author);
            tvInitial.setText(initialsOf(author));

            String createdAt = getStr(item, "created_at", "");
            String kostName = getStr(item, "kost_name", "");
            String timeText = formatRelative(createdAt);
            tvMeta.setText(kostName.isEmpty() ? timeText : timeText + " • " + kostName);

            tvCategory.setText(labelCategory(getStr(item, "category", "SEHARI_HARI")));

            String area = getStr(item, "area_tag", "");
            if (area.isEmpty()) {
                tvArea.setVisibility(View.GONE);
            } else {
                tvArea.setVisibility(View.VISIBLE);
                tvArea.setText("Area: " + area);
            }

            tvContent.setText(getStr(item, "content", ""));

            String imageUrl = getStr(item, "image_url", "");
            if (imageUrl.isEmpty()) {
                ivPhoto.setVisibility(View.GONE);
            } else {
                ivPhoto.setVisibility(View.VISIBLE);
                ImageLoaderUtil.loadImage(ivPhoto, imageUrl);
            }

            boolean isOwner = item.has("is_owner") && !item.get("is_owner").isJsonNull()
                    && item.get("is_owner").getAsBoolean();
            btnMore.setImageResource(isOwner ? R.drawable.ic_delete : R.drawable.ic_warning);
            btnMore.setContentDescription(isOwner ? "Hapus cerita" : "Laporkan cerita");

            boolean liked = item.has("is_liked_by_me") && !item.get("is_liked_by_me").isJsonNull()
                    && item.get("is_liked_by_me").getAsBoolean();
            int likes = item.has("likes_count") && !item.get("likes_count").isJsonNull()
                    ? item.get("likes_count").getAsInt() : 0;
            int comments = item.has("comments_count") && !item.get("comments_count").isJsonNull()
                    ? item.get("comments_count").getAsInt() : 0;

            int primary = ContextCompat.getColor(ctx, R.color.primary);
            int primarySoft = ContextCompat.getColor(ctx, R.color.primary_soft);
            int surfaceVar = ContextCompat.getColor(ctx, R.color.surface_variant);
            int secondary = ContextCompat.getColor(ctx, R.color.text_secondary);

            btnLike.setText("Suka (" + likes + ")");
            btnLike.setIconResource(liked ? R.drawable.ic_heart_filled : R.drawable.ic_heart_outline);
            btnLike.setBackgroundTintList(ColorStateList.valueOf(liked ? primarySoft : surfaceVar));
            btnLike.setTextColor(liked ? primary : secondary);
            btnLike.setIconTint(ColorStateList.valueOf(liked ? primary : secondary));

            btnComment.setText("Komentar (" + comments + ")");

            btnLike.setOnClickListener(v -> {
                if (listener != null) listener.onLikeClick(item, getAdapterPosition());
            });
            btnComment.setOnClickListener(v -> {
                if (listener != null) listener.onCommentClick(item, getAdapterPosition());
            });
            btnMore.setOnClickListener(v -> {
                if (listener != null) listener.onActionClick(item, getAdapterPosition());
            });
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
