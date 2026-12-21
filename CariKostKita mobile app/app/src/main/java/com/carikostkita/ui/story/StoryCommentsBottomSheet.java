package com.carikostkita.ui.story;

import android.app.Dialog;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.carikostkita.R;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.ui.adapter.StoryFeedAdapter;
import com.carikostkita.util.SessionManager;
import com.carikostkita.util.UserAvatarHelper;
import com.google.android.material.bottomsheet.BottomSheetBehavior;
import com.google.android.material.bottomsheet.BottomSheetDialog;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** BottomSheet komentar ala Threads/Facebook menggantikan AlertDialog lama. */
public class StoryCommentsBottomSheet extends BottomSheetDialogFragment {

    public static final String REQUEST_KEY = "ckk_story_comments_result";
    public static final String BUNDLE_STORY_ID = "story_id";
    public static final String BUNDLE_COMMENTS_COUNT = "comments_count";

    private static final String ARG_STORY_ID = "arg_story_id";
    private static final String ARG_AUTHOR_NAME = "arg_author_name";

    private long storyId;
    private String storyAuthor;
    private TextView tvTitle;
    private ProgressBar pbLoading;
    private TextView tvEmpty;
    private RecyclerView rvComments;
    private EditText etReply;
    private ImageButton btnSend;
    private CommentAdapter adapter;

    public static StoryCommentsBottomSheet newInstance(long storyId, String authorName) {
        StoryCommentsBottomSheet sheet = new StoryCommentsBottomSheet();
        Bundle args = new Bundle();
        args.putLong(ARG_STORY_ID, storyId);
        args.putString(ARG_AUTHOR_NAME, authorName);
        sheet.setArguments(args);
        return sheet;
    }

    @NonNull
    @Override
    public Dialog onCreateDialog(@Nullable Bundle savedInstanceState) {
        BottomSheetDialog dialog = (BottomSheetDialog) super.onCreateDialog(savedInstanceState);
        if (dialog.getWindow() != null) {
            dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        }
        dialog.setOnShowListener(dlg -> {
            View sheet = dialog.findViewById(com.google.android.material.R.id.design_bottom_sheet);
            if (sheet != null) {
                sheet.setBackgroundColor(android.graphics.Color.TRANSPARENT);
                BottomSheetBehavior.from(sheet).setState(BottomSheetBehavior.STATE_EXPANDED);
                BottomSheetBehavior.from(sheet).setSkipCollapsed(true);
            }
        });
        return dialog;
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.bottom_sheet_story_comments, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);

        Bundle args = getArguments();
        storyId = args != null ? args.getLong(ARG_STORY_ID, -1L) : -1L;
        storyAuthor = args != null ? args.getString(ARG_AUTHOR_NAME, "") : "";

        tvTitle = view.findViewById(R.id.tv_comments_sheet_title);
        pbLoading = view.findViewById(R.id.pb_comments_loading);
        tvEmpty = view.findViewById(R.id.tv_comments_empty);
        rvComments = view.findViewById(R.id.rv_comments_sheet);
        etReply = view.findViewById(R.id.et_comment_reply);
        btnSend = view.findViewById(R.id.btn_comment_send);

        if (storyAuthor != null && !storyAuthor.trim().isEmpty()) {
            etReply.setHint("Balas cerita " + storyAuthor.trim() + "...");
        }

        ImageView ivMyAvatar = view.findViewById(R.id.iv_comment_my_avatar);
        UserAvatarHelper.loadAvatar(ivMyAvatar, new SessionManager(requireContext()).getUserAvatar());

        view.findViewById(R.id.btn_comments_close).setOnClickListener(v -> dismiss());

        adapter = new CommentAdapter();
        rvComments.setLayoutManager(new LinearLayoutManager(requireContext()));
        rvComments.setAdapter(adapter);

        btnSend.setOnClickListener(v -> sendComment());
        loadComments();
    }

    private void loadComments() {
        if (storyId <= 0) return;
        pbLoading.setVisibility(View.VISIBLE);
        tvEmpty.setVisibility(View.GONE);
        SupabaseClient.getInstance().createStoryService().listComments(storyId, 1, 50)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (!isAdded()) return;
                        pbLoading.setVisibility(View.GONE);
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            tvEmpty.setVisibility(View.VISIBLE);
                            return;
                        }
                        JsonArray arr = response.body().getAsJsonArray("data");
                        List<JsonObject> rows = new ArrayList<>();
                        for (JsonElement el : arr) {
                            if (el.isJsonObject()) rows.add(el.getAsJsonObject());
                        }
                        adapter.submitList(rows);
                        tvEmpty.setVisibility(rows.isEmpty() ? View.VISIBLE : View.GONE);
                        tvTitle.setText(rows.isEmpty() ? "Balasan" : "Balasan (" + rows.size() + ")");
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isAdded()) return;
                        pbLoading.setVisibility(View.GONE);
                        tvEmpty.setText("Gagal memuat balasan.");
                        tvEmpty.setVisibility(View.VISIBLE);
                    }
                });
    }

    private void sendComment() {
        String msg = etReply.getText().toString().trim();
        if (msg.isEmpty() || storyId <= 0) return;

        JsonObject body = new JsonObject();
        body.addProperty("content", msg);
        btnSend.setEnabled(false);

        SupabaseClient.getInstance().createStoryService().createComment(storyId, body)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (!isAdded()) return;
                        btnSend.setEnabled(true);
                        if (!response.isSuccessful() || response.body() == null) {
                            Toast.makeText(requireContext(), "Gagal mengirim balasan.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        etReply.setText("");
                        if (response.body().has("data") && response.body().get("data").isJsonObject()) {
                            adapter.appendComment(response.body().getAsJsonObject("data"));
                            tvEmpty.setVisibility(View.GONE);
                            rvComments.scrollToPosition(adapter.getItemCount() - 1);
                        }
                        int count = response.body().has("comments_count")
                                ? response.body().get("comments_count").getAsInt()
                                : adapter.getItemCount();
                        tvTitle.setText("Balasan (" + count + ")");

                        Bundle result = new Bundle();
                        result.putLong(BUNDLE_STORY_ID, storyId);
                        result.putInt(BUNDLE_COMMENTS_COUNT, count);
                        getParentFragmentManager().setFragmentResult(REQUEST_KEY, result);
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isAdded()) return;
                        btnSend.setEnabled(true);
                        Toast.makeText(requireContext(), "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                    }
                });
    }

    private static class CommentAdapter extends RecyclerView.Adapter<CommentAdapter.CommentVH> {
        private final List<JsonObject> items = new ArrayList<>();

        void submitList(List<JsonObject> next) {
            items.clear();
            if (next != null) items.addAll(next);
            notifyDataSetChanged();
        }

        void appendComment(JsonObject cm) {
            if (cm == null) return;
            items.add(cm);
            notifyItemInserted(items.size() - 1);
        }

        @NonNull
        @Override
        public CommentVH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            View v = LayoutInflater.from(parent.getContext()).inflate(R.layout.item_story_comment, parent, false);
            return new CommentVH(v);
        }

        @Override
        public void onBindViewHolder(@NonNull CommentVH holder, int position) {
            JsonObject cm = items.get(position);
            String author = cm.has("author_name") && !cm.get("author_name").isJsonNull()
                    ? cm.get("author_name").getAsString().trim() : "Penghuni Kost";
            String avatar = cm.has("author_avatar_url") && !cm.get("author_avatar_url").isJsonNull()
                    ? cm.get("author_avatar_url").getAsString().trim() : "";
            String body = cm.has("content") && !cm.get("content").isJsonNull()
                    ? cm.get("content").getAsString().trim() : "";
            String time = cm.has("created_at") && !cm.get("created_at").isJsonNull()
                    ? StoryFeedAdapter.formatCompactTime(cm.get("created_at").getAsString()) : "Baru";

            holder.tvAuthor.setText(author);
            holder.tvBody.setText(body);
            holder.tvTime.setText(time);
            UserAvatarHelper.loadAvatar(holder.ivAvatar, avatar);
        }

        @Override
        public int getItemCount() {
            return items.size();
        }

        static class CommentVH extends RecyclerView.ViewHolder {
            final ImageView ivAvatar;
            final TextView tvAuthor;
            final TextView tvTime;
            final TextView tvBody;

            CommentVH(@NonNull View itemView) {
                super(itemView);
                ivAvatar = itemView.findViewById(R.id.iv_comment_avatar);
                tvAuthor = itemView.findViewById(R.id.tv_comment_author);
                tvTime = itemView.findViewById(R.id.tv_comment_time);
                tvBody = itemView.findViewById(R.id.tv_comment_body);
            }
        }
    }
}
