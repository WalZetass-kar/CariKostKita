package com.carikostkita.ui.story;

import android.app.Dialog;
import android.content.res.ColorStateList;
import android.net.Uri;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import com.carikostkita.R;
import com.carikostkita.data.location.UserLocationManager;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.repository.VerificationRepository;
import com.carikostkita.util.ImageLoaderUtil;
import com.carikostkita.util.SessionManager;
import com.carikostkita.util.UserAvatarHelper;
import com.google.android.material.bottomsheet.BottomSheetBehavior;
import com.google.android.material.bottomsheet.BottomSheetDialog;
import com.google.android.material.bottomsheet.BottomSheetDialogFragment;
import com.google.android.material.button.MaterialButton;
import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;

/** Modal BottomSheet pembuat postingan Cerita Anak Kost bergaya Threads. */
public class StoryComposerBottomSheet extends BottomSheetDialogFragment {

    public static final String REQUEST_KEY = "ckk_story_composer_result";
    public static final String BUNDLE_STORY_JSON = "story_json";
    private static final String ARG_AUTO_PICK_PHOTO = "auto_pick_photo";

    private EditText etContent;
    private EditText etArea;
    private TextView tvCharCount;
    private MaterialButton btnSubmit;
    private MaterialButton btnPickPhoto;
    private View flPhotoWrap;
    private ImageView ivPreview;

    private MaterialButton btnCatDaily;
    private MaterialButton btnCatInfo;
    private MaterialButton btnCatTips;
    private MaterialButton btnCatCurhat;

    private String selectedCategory = "SEHARI_HARI";
    private String uploadedImageUrl = null;
    private boolean autoPickLaunched = false;

    private final ActivityResultLauncher<String> photoPickerLauncher =
            registerForActivityResult(new ActivityResultContracts.GetContent(), this::handlePickedPhoto);

    public static StoryComposerBottomSheet newInstance(boolean autoPickPhoto) {
        StoryComposerBottomSheet sheet = new StoryComposerBottomSheet();
        Bundle args = new Bundle();
        args.putBoolean(ARG_AUTO_PICK_PHOTO, autoPickPhoto);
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
        return inflater.inflate(R.layout.bottom_sheet_story_composer, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);

        SessionManager session = new SessionManager(requireContext());
        ImageView ivAvatar = view.findViewById(R.id.iv_composer_avatar);
        TextView tvAuthor = view.findViewById(R.id.tv_composer_author);
        UserAvatarHelper.loadAvatar(ivAvatar, session.getUserAvatar());
        String name = session.getUserName();
        tvAuthor.setText(name != null && !name.trim().isEmpty() ? name.trim() : "Penghuni Kost");

        etContent = view.findViewById(R.id.et_composer_content);
        etArea = view.findViewById(R.id.et_composer_area);
        tvCharCount = view.findViewById(R.id.tv_composer_char_count);
        btnSubmit = view.findViewById(R.id.btn_composer_submit);
        btnPickPhoto = view.findViewById(R.id.btn_composer_pick_photo);
        flPhotoWrap = view.findViewById(R.id.fl_composer_photo_wrap);
        ivPreview = view.findViewById(R.id.iv_composer_preview);

        btnCatDaily = view.findViewById(R.id.btn_cat_daily);
        btnCatInfo = view.findViewById(R.id.btn_cat_info);
        btnCatTips = view.findViewById(R.id.btn_cat_tips);
        btnCatCurhat = view.findViewById(R.id.btn_cat_curhat);

        String city = UserLocationManager.getInstance(requireContext()).getActiveCity();
        if (city != null && !city.trim().isEmpty() && !"Semua Kota".equalsIgnoreCase(city.trim())) {
            etArea.setText(city.trim());
        }

        view.findViewById(R.id.btn_composer_cancel).setOnClickListener(v -> dismiss());
        btnPickPhoto.setOnClickListener(v -> photoPickerLauncher.launch("image/*"));
        view.findViewById(R.id.btn_composer_remove_photo).setOnClickListener(v -> {
            uploadedImageUrl = null;
            flPhotoWrap.setVisibility(View.GONE);
            btnPickPhoto.setText("Foto");
        });

        btnCatDaily.setOnClickListener(v -> selectCategory("SEHARI_HARI"));
        btnCatInfo.setOnClickListener(v -> selectCategory("INFO_SEKITAR"));
        btnCatTips.setOnClickListener(v -> selectCategory("TIPS_KOST"));
        btnCatCurhat.setOnClickListener(v -> selectCategory("CURHAT"));
        updateCategoryUi();

        etContent.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                int len = s != null ? s.toString().trim().length() : 0;
                int rawLen = s != null ? s.length() : 0;
                tvCharCount.setText(rawLen + "/1000");
                updateSubmitState(len >= 3);
            }

            @Override
            public void afterTextChanged(Editable s) {}
        });
        updateSubmitState(false);

        btnSubmit.setOnClickListener(v -> publishStory());

        boolean autoPick = getArguments() != null && getArguments().getBoolean(ARG_AUTO_PICK_PHOTO, false);
        if (autoPick && !autoPickLaunched) {
            autoPickLaunched = true;
            view.post(() -> photoPickerLauncher.launch("image/*"));
        } else {
            etContent.requestFocus();
        }
    }

    private void selectCategory(String code) {
        selectedCategory = code;
        updateCategoryUi();
    }

    private void updateCategoryUi() {
        styleCategoryChip(btnCatDaily, "SEHARI_HARI".equals(selectedCategory));
        styleCategoryChip(btnCatInfo, "INFO_SEKITAR".equals(selectedCategory));
        styleCategoryChip(btnCatTips, "TIPS_KOST".equals(selectedCategory));
        styleCategoryChip(btnCatCurhat, "CURHAT".equals(selectedCategory));
    }

    private void styleCategoryChip(MaterialButton btn, boolean active) {
        int primary = ContextCompat.getColor(requireContext(), R.color.primary);
        int onPrimary = ContextCompat.getColor(requireContext(), R.color.on_primary);
        int surfaceVar = ContextCompat.getColor(requireContext(), R.color.surface_variant);
        int textPrimary = ContextCompat.getColor(requireContext(), R.color.text_primary);
        btn.setBackgroundTintList(ColorStateList.valueOf(active ? primary : surfaceVar));
        btn.setTextColor(active ? onPrimary : textPrimary);
    }

    private void updateSubmitState(boolean enabled) {
        btnSubmit.setEnabled(enabled);
        btnSubmit.setAlpha(enabled ? 1f : 0.45f);
    }

    private void handlePickedPhoto(@Nullable Uri uri) {
        if (uri == null || !isAdded()) return;
        btnPickPhoto.setEnabled(false);
        btnPickPhoto.setText("Mengunggah...");
        new VerificationRepository(requireContext()).upload(uri, "cerita", new DataCallback<String>() {
            @Override
            public void onSuccess(String url) {
                if (!isAdded()) return;
                btnPickPhoto.setEnabled(true);
                btnPickPhoto.setText("Ganti Foto");
                uploadedImageUrl = url;
                flPhotoWrap.setVisibility(View.VISIBLE);
                ImageLoaderUtil.loadImage(ivPreview, url);
            }

            @Override
            public void onError(String message) {
                if (!isAdded()) return;
                btnPickPhoto.setEnabled(true);
                btnPickPhoto.setText("Foto");
                Toast.makeText(requireContext(), message != null ? message : "Gagal unggah foto.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private void publishStory() {
        String text = etContent.getText().toString().trim();
        if (text.length() < 3) {
            Toast.makeText(requireContext(), "Tuliskan cerita minimal 3 karakter.", Toast.LENGTH_SHORT).show();
            return;
        }
        String area = etArea.getText().toString().trim();

        JsonObject body = new JsonObject();
        body.addProperty("content", text);
        body.addProperty("category", selectedCategory);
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
                        if (!isAdded()) return;
                        btnSubmit.setText("Bagikan");
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            updateSubmitState(text.length() >= 3);
                            Toast.makeText(requireContext(), "Gagal membagikan cerita.", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        Bundle result = new Bundle();
                        result.putString(BUNDLE_STORY_JSON, response.body().getAsJsonObject("data").toString());
                        getParentFragmentManager().setFragmentResult(REQUEST_KEY, result);
                        Toast.makeText(requireContext(), "Cerita berhasil dibagikan!", Toast.LENGTH_SHORT).show();
                        dismissAllowingStateLoss();
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (!isAdded()) return;
                        btnSubmit.setText("Bagikan");
                        updateSubmitState(text.length() >= 3);
                        Toast.makeText(requireContext(), "Koneksi gagal.", Toast.LENGTH_SHORT).show();
                    }
                });
    }
}
