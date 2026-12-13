package com.carikostkita.ui.detail;

import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.interpolator.view.animation.FastOutSlowInInterpolator;
import androidx.viewpager2.widget.ViewPager2;
import com.carikostkita.R;
import com.carikostkita.data.model.Fasilitas;
import com.carikostkita.data.model.Kost;
import com.carikostkita.data.model.KostReport;
import com.carikostkita.data.model.StatusKost;
import com.carikostkita.data.model.TipeKost;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.repository.KostRepository;
import com.carikostkita.data.repository.ReportRepository;
import com.carikostkita.ui.adapter.FotoSliderAdapter;
import com.carikostkita.ui.main.chat.ChatRoomActivity;
import com.carikostkita.util.AppDialogHelper;
import com.carikostkita.util.IntentHelper;
import com.carikostkita.util.SessionManager;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;
import java.util.Locale;

public class DetailKostActivity extends AppCompatActivity {

    private ViewPager2 vpPhotos;
    private TextView tvPhotoIndicator;
    private TextView tvTipe;
    private TextView tvStatus;
    private TextView tvName;
    private TextView tvPrice;
    private TextView tvAddress;
    private LinearLayout layoutPatokan;
    private TextView tvPatokan;
    private TextView tvCoordinates;
    private Button btnDetailOpenMap;
    private TextView tvDesc;
    private TextView tvDetailUkuranKamar;
    private TextView tvDetailKamarTersedia;
    private TextView tvDetailKamarTerisi;
    private ViewGroup layoutFacilities;
    private ImageButton btnFavorite;
    private Button btnActionChat;
    private Button btnActionWhatsApp;
    private MaterialButton btnDetailReport;
    private MaterialButton btnDetailWaitlist;
    private boolean isWaitlisted = false;
    private View layoutSkeleton;
    private View scrollContent;

    private KostRepository kostRepository;
    private ReportRepository reportRepository;
    private SessionManager sessionManager;
    private Kost currentKost;
    private org.osmdroid.views.MapView miniMap;
    private String idKost;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_detail_kost);

        kostRepository = new KostRepository(this);
        reportRepository = new ReportRepository(this);
        sessionManager = new SessionManager(this);

        String extraStr = getIntent().getStringExtra("kost_id");
        if (extraStr != null && !extraStr.isEmpty()) {
            idKost = extraStr;
        } else {
            int legacy = getIntent().getIntExtra("kost_id", -1);
            if (legacy != -1) idKost = String.valueOf(legacy);
        }

        if (idKost == null || idKost.isEmpty() || "-1".equals(idKost)) {
            Toast.makeText(this, "Data kost tidak valid", Toast.LENGTH_SHORT).show();
            finish();
            return;
        }

        initViews();
        loadKostDetail();
    }

    private void initViews() {
        ImageButton btnBack = findViewById(R.id.btn_detail_back);
        ImageButton btnShare = findViewById(R.id.btn_detail_share);
        btnFavorite = findViewById(R.id.btn_detail_favorite);

        vpPhotos = findViewById(R.id.vp_detail_photos);
        tvPhotoIndicator = findViewById(R.id.tv_photo_indicator);
        tvTipe = findViewById(R.id.tv_detail_tipe);
        tvStatus = findViewById(R.id.tv_detail_status);
        tvName = findViewById(R.id.tv_detail_name);
        tvPrice = findViewById(R.id.tv_detail_price);
        tvDetailUkuranKamar = findViewById(R.id.tv_detail_ukuran_kamar);
        tvDetailKamarTersedia = findViewById(R.id.tv_detail_kamar_tersedia);
        tvDetailKamarTerisi = findViewById(R.id.tv_detail_kamar_terisi);
        tvAddress = findViewById(R.id.tv_detail_address);
        layoutPatokan = findViewById(R.id.layout_detail_patokan);
        tvPatokan = findViewById(R.id.tv_detail_patokan);
        tvCoordinates = findViewById(R.id.tv_detail_coordinates);
        btnDetailOpenMap = findViewById(R.id.btn_detail_open_map);
        tvDesc = findViewById(R.id.tv_detail_desc);
        layoutFacilities = findViewById(R.id.layout_detail_facilities);
        btnActionChat = findViewById(R.id.btn_action_chat);
        btnActionWhatsApp = findViewById(R.id.btn_action_whatsapp);
        btnDetailReport = findViewById(R.id.btn_detail_report);
        btnDetailWaitlist = findViewById(R.id.btn_detail_waitlist);
        layoutSkeleton = findViewById(R.id.skeleton_detail_kost);
        scrollContent = findViewById(R.id.scroll_detail_content);

        if (btnDetailReport != null) {
            btnDetailReport.setOnClickListener(v -> showReportKostDialog());
        }

        btnBack.setOnClickListener(v -> finish());

        btnShare.setOnClickListener(v -> {
            if (currentKost != null) {
                IntentHelper.shareKost(DetailKostActivity.this, currentKost);
            }
        });

        btnFavorite.setOnClickListener(v -> {
            if (!com.carikostkita.util.AuthPrompt.require(DetailKostActivity.this,
                    "Masuk untuk menyimpan kost favorit dan membukanya lagi kapan saja.")) {
                return;
            }
            if (currentKost != null) {
                // Heart bounce micro-animation: 0.8 -> 1.15 -> 1.0 (200ms)
                btnFavorite.setScaleX(0.8f);
                btnFavorite.setScaleY(0.8f);
                btnFavorite.animate()
                        .scaleX(1.15f)
                        .scaleY(1.15f)
                        .setDuration(100)
                        .setInterpolator(new FastOutSlowInInterpolator())
                        .withEndAction(() -> btnFavorite.animate()
                                .scaleX(1.0f)
                                .scaleY(1.0f)
                                .setDuration(100)
                                .setInterpolator(new FastOutSlowInInterpolator())
                                .start())
                        .start();

                kostRepository.toggleFavorite(sessionManager.getUserUid(), currentKost, new DataCallback<Boolean>() {
                    @Override
                    public void onSuccess(Boolean isFavorite) {
                        currentKost.setFavorite(isFavorite);
                        updateFavoriteIcon(isFavorite);
                        if (isFavorite) new com.carikostkita.data.repository.AnalyticsRepository(DetailKostActivity.this)
                                .log(com.carikostkita.data.repository.AnalyticsRepository.FAVORITE_ADD, currentKost.getId());
                        String msg = isFavorite ? "Ditambahkan ke Favorit" : "Dihapus dari Favorit";
                        Toast.makeText(DetailKostActivity.this, msg, Toast.LENGTH_SHORT).show();
                    }

                    @Override
                    public void onError(String message) {
                        Toast.makeText(DetailKostActivity.this, message, Toast.LENGTH_SHORT).show();
                    }
                });
            }
        });

        btnDetailOpenMap.setOnClickListener(v -> {
            if (currentKost != null) {
                IntentHelper.openGoogleMaps(
                        DetailKostActivity.this,
                        currentKost.getLatitude(),
                        currentKost.getLongitude(),
                        currentKost.getNamaKost()
                );
            }
        });

        btnActionChat.setOnClickListener(v -> {
            if (currentKost == null) return;
            if (!com.carikostkita.util.AuthPrompt.require(DetailKostActivity.this,
                    "Masuk untuk bertanya langsung ke pemilik kost lewat chat.")) {
                return;
            }
            Intent intent = new Intent(DetailKostActivity.this, ChatRoomActivity.class);
            intent.putExtra("kost_id", currentKost.getId());
            intent.putExtra("id_pemilik", currentKost.getOwnerId());
            intent.putExtra("nama_kost", currentKost.getNamaKost());
            intent.putExtra("foto_kost", currentKost.getFotoUtama());
            intent.putExtra("harga_kost", currentKost.getHarga());
            String lokasi = currentKost.getKecamatan() != null && !currentKost.getKecamatan().isEmpty()
                    ? (currentKost.getKecamatan() + ", " + currentKost.getKota())
                    : currentKost.getKota();
            intent.putExtra("lokasi_kost", lokasi);
            intent.putExtra("status_kost", currentKost.getStatus() != null ? currentKost.getStatus().name() : "TERSEDIA");
            startActivity(intent);
        });

        btnActionWhatsApp.setOnClickListener(v -> {
            if (currentKost != null) {
                String tipe = currentKost.getTipeKost() != null ? currentKost.getTipeKost().getDisplayName() : "Kost";
                String harga = currentKost.getFormattedHarga();
                String template = "Halo pemilik " + currentKost.getNamaKost() + ",\n" +
                        "Saya menemukan kost Anda melalui aplikasi CariKostKita.\n" +
                        "• Tipe: " + tipe + "\n" +
                        "• Biaya sewa: " + harga + "\n" +
                        "Apakah saat ini masih tersedia kamar kosong? Saya tertarik untuk bertanya info lebih lanjut dan menjadwalkan survei lokasi. Terima kasih!";
                IntentHelper.openWhatsApp(
                        DetailKostActivity.this,
                        currentKost.getNoWhatsapp(),
                        template
                );
            }
        });
    }

    private void showLoadError(String message) {
        View errorLayout = findViewById(R.id.layout_detail_error);
        View bottomBar = findViewById(R.id.bottom_action_bar);
        if (scrollContent != null) scrollContent.setVisibility(View.GONE);
        if (bottomBar != null) bottomBar.setVisibility(View.GONE);
        if (errorLayout == null) return;
        errorLayout.setVisibility(View.VISIBLE);
        boolean offline = com.carikostkita.util.ErrorMessages.isOffline(message);
        TextView title = findViewById(R.id.tv_detail_error_title);
        TextView desc = findViewById(R.id.tv_detail_error_desc);
        android.widget.ImageView icon = findViewById(R.id.iv_detail_error_icon);
        if (title != null) title.setText(offline ? "Kamu Sedang Offline" : "Kost Tidak Dapat Dibuka");
        if (desc != null) desc.setText(message);
        if (icon != null) icon.setImageResource(offline ? R.drawable.ic_error_circle : R.drawable.ic_warning);
        View retry = findViewById(R.id.btn_detail_retry);
        if (retry != null) {
            retry.setOnClickListener(v -> {
                errorLayout.setVisibility(View.GONE);
                if (bottomBar != null) bottomBar.setVisibility(View.VISIBLE);
                loadKostDetail();
            });
        }
    }

    private void loadKostDetail() {
        long startTime = com.carikostkita.util.SkeletonHelper.markStart();
        if (layoutSkeleton != null) layoutSkeleton.setVisibility(View.VISIBLE);
        if (scrollContent != null) scrollContent.setVisibility(View.GONE);

        String userId = sessionManager.getUserUid();
        kostRepository.getKostDetail(idKost, userId, new DataCallback<Kost>() {
            @Override
            public void onSuccess(Kost kost) {
                com.carikostkita.util.SkeletonHelper.complete(startTime, () -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (layoutSkeleton != null) layoutSkeleton.setVisibility(View.GONE);
                    if (scrollContent != null) scrollContent.setVisibility(View.VISIBLE);
                    currentKost = kost;
                    renderKostData(kost);
                });
            }

            @Override
            public void onError(String message) {
                com.carikostkita.util.SkeletonHelper.complete(startTime, () -> {
                    if (isFinishing() || isDestroyed()) return;
                    if (layoutSkeleton != null) layoutSkeleton.setVisibility(View.GONE);
                    showLoadError(message);
                });
            }
        });
    }

    private void renderKostData(Kost kost) {
        tvName.setText(kost.getNamaKost());
        tvPrice.setText(kost.getFormattedHarga());
        String address = kost.getFullAddress();
        tvAddress.setText(address.isEmpty() ? "Alamat belum diisi pemilik" : address);

        // Ringkasan area + jarak dari lokasi yang dipilih pengguna
        TextView tvAreaSummary = findViewById(R.id.tv_detail_area_summary);
        if (tvAreaSummary != null) {
            String area = kost.getFullLocation();
            double myLat = sessionManager.getUserSelectedLat();
            double myLng = sessionManager.getUserSelectedLng();
            if (myLat != 0 && myLng != 0 && kost.hasCoordinates()) {
                area = com.carikostkita.util.GeoUtil.formatDistance(com.carikostkita.util.GeoUtil.distanceKm(
                        myLat, myLng, kost.getLatitude(), kost.getLongitude())) + " dari lokasimu • " + area;
            }
            tvAreaSummary.setText(area);
            tvAreaSummary.setVisibility(area == null || area.isEmpty() ? View.GONE : View.VISIBLE);
        }

        if (kost.getPatokan() != null && !kost.getPatokan().trim().isEmpty()) {
            layoutPatokan.setVisibility(View.VISIBLE);
            tvPatokan.setText("Patokan: " + kost.getPatokan().trim());
        } else {
            layoutPatokan.setVisibility(View.GONE);
        }

        setupMiniMap(kost);

        tvDesc.setText(kost.getDeskripsi() != null && !kost.getDeskripsi().isEmpty() ? kost.getDeskripsi() : "Tidak ada deskripsi tambahan.");

        // Room specs
        // Tampilkan hanya data yang diisi pemilik, tanpa angka karangan
        tvDetailUkuranKamar.setText(kost.getUkuranKamar() != null ? kost.getUkuranKamar() : "Belum diisi");
        tvDetailKamarTersedia.setText(kost.hasRoomInfo() ? kost.getKamarTersedia() + " Kamar" : "Tanya pemilik");
        if (kost.hasRoomInfo() && kost.getTotalKamar() > 0) {
            tvDetailKamarTerisi.setText(kost.getKamarTerisi() + " / " + kost.getTotalKamar() + " Kamar");
        } else {
            tvDetailKamarTerisi.setText("–");
        }

        // Tipe Kost Badge
        if (kost.getTipeKost() == TipeKost.PUTRI) {
            tvTipe.setText("PUTRI");
            tvTipe.setBackgroundResource(R.drawable.bg_badge_putri);
            tvTipe.setTextColor(ContextCompat.getColor(this, R.color.badge_putri));
        } else if (kost.getTipeKost() == TipeKost.PUTRA) {
            tvTipe.setText("PUTRA");
            tvTipe.setBackgroundResource(R.drawable.bg_badge_putra);
            tvTipe.setTextColor(ContextCompat.getColor(this, R.color.badge_putra));
        } else {
            tvTipe.setText("CAMPUR");
            tvTipe.setBackgroundResource(R.drawable.bg_badge_campur);
            tvTipe.setTextColor(ContextCompat.getColor(this, R.color.badge_campur));
        }

        // Status Badge
        if (kost.isAvailable()) {
            tvStatus.setText("Tersedia");
            tvStatus.setBackgroundResource(R.drawable.bg_badge_tersedia);
            tvStatus.setTextColor(ContextCompat.getColor(this, R.color.status_tersedia));
        } else {
            tvStatus.setText(kost.getStatus() == StatusKost.TIDAK_AKTIF ? "Nonaktif" : "Penuh");
            tvStatus.setBackgroundResource(R.drawable.bg_badge_penuh);
            tvStatus.setTextColor(ContextCompat.getColor(this, R.color.status_penuh));
        }

        updateFavoriteIcon(kost.isFavorite());

        boolean hasWhatsapp = kost.getNoWhatsapp() != null && !kost.getNoWhatsapp().trim().isEmpty();
        if (btnActionWhatsApp != null) btnActionWhatsApp.setVisibility(hasWhatsapp ? View.VISIBLE : View.GONE);
        loadOwnerCard(kost.getOwnerId());
        renderBiayaAturan(kost);
        loadUtilityFeesAndCalculator(kost);
        loadEnvironmentLandmarks(kost);
        loadPublicRooms(kost);
        renderRating(kost);
        setupSurvey(kost);
        setupBookingButton(kost);
        setupWaitlistButton(kost);
        setupCompareButton(kost);
        loadReviews(kost);
        new com.carikostkita.data.repository.AnalyticsRepository(this).log(
                com.carikostkita.data.repository.AnalyticsRepository.VIEW_DETAIL, kost.getId());

        // Setup Photo Slider
        FotoSliderAdapter sliderAdapter = new FotoSliderAdapter();
        vpPhotos.setAdapter(sliderAdapter);
        sliderAdapter.submitList(kost.getListFoto());

        int totalPhotos = (kost.getListFoto() != null) ? kost.getListFoto().size() : 0;
        if (totalPhotos <= 1) {
            tvPhotoIndicator.setVisibility(View.GONE);
        } else {
            tvPhotoIndicator.setVisibility(View.VISIBLE);
            tvPhotoIndicator.setText("1/" + totalPhotos + " Foto");
            vpPhotos.registerOnPageChangeCallback(new ViewPager2.OnPageChangeCallback() {
                @Override
                public void onPageSelected(int position) {
                    super.onPageSelected(position);
                    tvPhotoIndicator.setText((position + 1) + "/" + totalPhotos + " Foto");
                }
            });
        }

        // Setup Facilities List
        layoutFacilities.removeAllViews();
        java.util.List<String> displayFasilitas = new java.util.ArrayList<>();
        if (kost.getListFasilitas() != null && !kost.getListFasilitas().isEmpty()) {
            for (Fasilitas f : kost.getListFasilitas()) {
                if (f != null && f.getNamaFasilitas() != null) {
                    displayFasilitas.add(f.getNamaFasilitas());
                }
            }
        } else if (kost.getFasilitas() != null && !kost.getFasilitas().isEmpty()) {
            for (String s : kost.getFasilitas()) {
                if (s != null && !s.trim().isEmpty()) {
                    displayFasilitas.add(s.trim());
                }
            }
        } else if (kost.getTopFacilities() != null && !kost.getTopFacilities().isEmpty()) {
            displayFasilitas.addAll(kost.getTopFacilities());
        }

        if (!displayFasilitas.isEmpty()) {
            LayoutInflater inflater = LayoutInflater.from(this);
            for (String fName : displayFasilitas) {
                View chip = inflater.inflate(R.layout.item_fasilitas_chip, layoutFacilities, false);
                TextView tv = chip.findViewById(R.id.tv_fasilitas_name);
                tv.setText(fName);
                layoutFacilities.addView(chip);
            }
        } else {
            TextView tvEmpty = new TextView(this);
            tvEmpty.setText("Tidak ada rincian fasilitas tercatat.");
            tvEmpty.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            layoutFacilities.addView(tvEmpty);
        }

        // Role-Based Contextual Adaptations:
        if (sessionManager.isDeveloper()) {
            // Mode Moderasi Developer: sembunyikan aksi pencari
            if (btnFavorite != null) btnFavorite.setVisibility(View.GONE);
            if (btnActionChat != null) btnActionChat.setVisibility(View.GONE);
            if (btnDetailReport != null) btnDetailReport.setVisibility(View.GONE);
        } else if (sessionManager.isPemilikKost() && (kost.getOwnerId() != null && kost.getOwnerId().equals(sessionManager.getUserUid()))) {
            // Mode Pratinjau Pemilik: pemilik meninjau properti kost miliknya sendiri
            if (btnFavorite != null) btnFavorite.setVisibility(View.GONE);
            if (btnActionChat != null) btnActionChat.setVisibility(View.GONE);
            if (btnDetailReport != null) btnDetailReport.setVisibility(View.GONE);
        }
    }

    private void updateFavoriteIcon(boolean isFavorite) {
        if (btnFavorite != null) {
            btnFavorite.setImageResource(isFavorite ? R.drawable.ic_heart_filled : R.drawable.ic_heart_outline);
        }
    }

    private void showReportKostDialog() {
        if (currentKost == null) return;
        if (!com.carikostkita.util.AuthPrompt.require(this, "Masuk untuk melaporkan data kost yang tidak sesuai.")) {
            return;
        }

        String[] categories = new String[]{
                "Alamat tidak sesuai",
                "Foto tidak sesuai",
                "Harga tidak sesuai",
                "Kost penuh / tidak tersedia",
                "Informasi fasilitas salah",
                "Masalah dengan pemilik",
                "Lainnya"
        };
        final int[] selectedCategoryIndex = {0};

        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(48, 20, 48, 16);

        TextView tvCategoryPrompt = new TextView(this);
        tvCategoryPrompt.setText("Pilih Alasan Pelaporan:");
        tvCategoryPrompt.setTextSize(13);
        tvCategoryPrompt.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        tvCategoryPrompt.setTypeface(null, android.graphics.Typeface.BOLD);
        container.addView(tvCategoryPrompt);

        android.widget.Spinner spCategory = new android.widget.Spinner(this);
        android.widget.ArrayAdapter<String> spinnerAdapter = new android.widget.ArrayAdapter<>(
                this, android.R.layout.simple_spinner_dropdown_item, categories);
        spCategory.setAdapter(spinnerAdapter);
        LinearLayout.LayoutParams spLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        spLp.topMargin = 12;
        spCategory.setLayoutParams(spLp);
        container.addView(spCategory);

        TextInputLayout tilDeskripsi = new TextInputLayout(this, null, com.google.android.material.R.attr.textInputOutlinedStyle);
        tilDeskripsi.setHint("Jelaskan masalah secara detail (opsional)");
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = 20;
        tilDeskripsi.setLayoutParams(lp);

        TextInputEditText etDeskripsi = new TextInputEditText(this);
        etDeskripsi.setLines(3);
        tilDeskripsi.addView(etDeskripsi);
        container.addView(tilDeskripsi);

        new MaterialAlertDialogBuilder(this)
                .setTitle("Laporkan Kost Bermasalah")
                .setView(container)
                .setPositiveButton("Kirim Laporan", (dialog, which) -> {
                    String selectedCategory = categories[spCategory.getSelectedItemPosition()];
                    String deskripsi = etDeskripsi.getText() != null ? etDeskripsi.getText().toString().trim() : "";

                    KostReport report = new KostReport(
                            currentKost.getId(),
                            sessionManager.getUserUid(),
                            currentKost.getOwnerId(),
                            selectedCategory,
                            deskripsi.isEmpty() ? "Laporan data tidak sesuai kategori " + selectedCategory : deskripsi
                    );

                    reportRepository.submitReport(report, sessionManager.getUserName(), new DataCallback<Long>() {
                        @Override
                        public void onSuccess(Long reportId) {
                            AppDialogHelper.showSuccessDialog(DetailKostActivity.this,
                                    "Laporan Terkirim",
                                    "Terima kasih atas laporan Anda. Tim Developer/Admin CariKostKita akan segera memverifikasi dan menindaklanjuti informasi properti ini.");
                        }

                        @Override
                        public void onError(String message) {
                            Toast.makeText(DetailKostActivity.this, message, Toast.LENGTH_SHORT).show();
                        }
                    });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    /** Peta mini non-interaktif; ketuk untuk membuka rute di aplikasi peta. */
    private void setupMiniMap(Kost kost) {
        View frame = findViewById(R.id.frame_detail_mini_map);
        if (!kost.hasCoordinates()) {
            if (frame != null) frame.setVisibility(View.GONE);
            tvCoordinates.setText("Titik peta belum diatur pemilik. Gunakan alamat di atas atau tanyakan lewat chat.");
            btnDetailOpenMap.setVisibility(View.GONE);
            return;
        }
        tvCoordinates.setText("Ketuk peta untuk melihat rute");
        btnDetailOpenMap.setVisibility(View.VISIBLE);
        if (frame == null) return;
        frame.setVisibility(View.VISIBLE);
        miniMap = findViewById(R.id.map_detail_mini);
        if (miniMap == null) return;
        miniMap.setTileSource(org.osmdroid.tileprovider.tilesource.TileSourceFactory.MAPNIK);
        miniMap.setMultiTouchControls(false);
        miniMap.getZoomController().setVisibility(org.osmdroid.views.CustomZoomButtonsController.Visibility.NEVER);
        org.osmdroid.util.GeoPoint point = new org.osmdroid.util.GeoPoint(kost.getLatitude(), kost.getLongitude());
        miniMap.getController().setZoom(16.0);
        miniMap.getController().setCenter(point);
        miniMap.getOverlays().clear();
        org.osmdroid.views.overlay.Marker marker = new org.osmdroid.views.overlay.Marker(miniMap);
        marker.setPosition(point);
        marker.setIcon(ContextCompat.getDrawable(this, R.drawable.ic_map_pin_primary));
        marker.setAnchor(org.osmdroid.views.overlay.Marker.ANCHOR_CENTER, org.osmdroid.views.overlay.Marker.ANCHOR_BOTTOM);
        marker.setInfoWindow(null);
        miniMap.getOverlays().add(marker);
        View touch = findViewById(R.id.view_detail_map_touch);
        if (touch != null) touch.setOnClickListener(v -> btnDetailOpenMap.performClick());
    }

    /** Kartu pemilik: nama, foto, status terverifikasi, dan lama bergabung. */
    private void loadOwnerCard(String ownerId) {
        View card = findViewById(R.id.card_detail_owner);
        if (card == null || ownerId == null || ownerId.isEmpty()) return;
        new com.carikostkita.data.repository.UserRepository(this).getUserById(ownerId,
                new DataCallback<com.carikostkita.data.model.User>() {
                    @Override
                    public void onSuccess(com.carikostkita.data.model.User owner) {
                        if (isFinishing() || isDestroyed()) return;
                        card.setVisibility(View.VISIBLE);
                        TextView name = findViewById(R.id.tv_detail_owner_name);
                        TextView badge = findViewById(R.id.tv_detail_owner_badge);
                        TextView since = findViewById(R.id.tv_detail_owner_since);
                        android.widget.ImageView avatar = findViewById(R.id.iv_detail_owner_avatar);
                        if (name != null) name.setText(owner.getNama() != null ? owner.getNama() : "Pemilik Kost");
                        if (avatar != null) com.carikostkita.util.UserAvatarHelper.loadAvatar(avatar, owner.getAvatarUrl());
                        if (badge != null) {
                            if (owner.getRole() == com.carikostkita.data.model.Role.PEMILIK_KOST) {
                                badge.setText("Pemilik terverifikasi");
                            } else if (owner.getRole() != null && owner.getRole().isDeveloper()) {
                                badge.setText("Dikelola tim CariKostKita");
                            } else {
                                badge.setVisibility(View.GONE);
                            }
                        }
                        String joined = formatJoined(owner.getCreatedAt());
                        if (since != null && joined != null) {
                            since.setText("Bergabung sejak " + joined);
                            since.setVisibility(View.VISIBLE);
                        }
                    }

                    @Override
                    public void onError(String message) {
                        card.setVisibility(View.GONE);
                    }
                });
    }

    private static String formatJoined(String isoDate) {
        if (isoDate == null || isoDate.length() < 7) return null;
        try {
            java.util.Date d = new java.text.SimpleDateFormat("yyyy-MM", Locale.US).parse(isoDate.substring(0, 7));
            return d == null ? null : new java.text.SimpleDateFormat("MMMM yyyy", new Locale("in", "ID")).format(d);
        } catch (Exception e) {
            return null;
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (miniMap != null) miniMap.onResume();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (miniMap != null) miniMap.onPause();
    }

    // ===== Biaya, rating, survei, ulasan =====

    private void renderBiayaAturan(Kost kost) {
        View section = findViewById(R.id.layout_detail_biaya);
        TextView tv = findViewById(R.id.tv_detail_biaya);
        com.google.android.material.chip.ChipGroup cg = findViewById(R.id.cg_detail_aturan);
        if (section == null || tv == null || cg == null) return;
        StringBuilder sb = new StringBuilder();
        if (kost.isListrikTermasuk()) {
            sb.append("Listrik: Sudah termasuk dalam harga sewa (All-in)\n");
        } else {
            sb.append("Listrik: Token mandiri (dibayar terpisah sesuai pemakaian)\n");
        }
        if (kost.getDeposit() != null) sb.append("Deposit: ").append(com.carikostkita.util.FormatUtil.formatRupiah(kost.getDeposit())).append("\n");
        if (kost.getMinimalSewaBulan() != null) sb.append("Minimal sewa: ").append(kost.getMinimalSewaBulan()).append(" bulan\n");
        if (kost.getBiayaTambahan() != null) sb.append("Biaya lain: ").append(kost.getBiayaTambahan()).append("\n");
        long hargaBulanPertama = Math.round(kost.getHarga());
        long depositAwal = kost.getDeposit() != null ? kost.getDeposit() : 0L;
        if (hargaBulanPertama > 0) {
            sb.append("\nSimulasi Total Biaya Masuk (Bulan Pertama):\n");
            sb.append("• Sewa bulan pertama: ").append(com.carikostkita.util.FormatUtil.formatRupiah(hargaBulanPertama)).append("\n");
            if (depositAwal > 0) {
                sb.append("• Deposit awal: ").append(com.carikostkita.util.FormatUtil.formatRupiah(depositAwal)).append("\n");
            }
            sb.append("• Estimasi total masuk: ").append(com.carikostkita.util.FormatUtil.formatRupiah(hargaBulanPertama + depositAwal));
            if (kost.getBiayaTambahan() != null && !kost.getBiayaTambahan().trim().isEmpty()) {
                sb.append(" (+ biaya tambahan)");
            }
        }
        String text = sb.toString().trim();
        tv.setText(text);
        tv.setVisibility(text.isEmpty() ? View.GONE : View.VISIBLE);
        cg.removeAllViews();
        for (String rule : kost.getAturan()) {
            com.google.android.material.chip.Chip chip = new com.google.android.material.chip.Chip(this);
            chip.setText(rule);
            chip.setClickable(false);
            chip.setChipBackgroundColor(android.content.res.ColorStateList.valueOf(ContextCompat.getColor(this, R.color.primary_soft)));
            chip.setTextColor(ContextCompat.getColor(this, R.color.primary));
            cg.addView(chip);
        }
        section.setVisibility(text.isEmpty() && kost.getAturan().isEmpty() ? View.GONE : View.VISIBLE);
    }

    /** Fitur E (Iqbal): Muat transparansi komponen utilitas & sediakan Kalkulator Biaya Hidup Kost. */
    private void loadUtilityFeesAndCalculator(Kost kost) {
        View card = findViewById(R.id.card_detail_living_cost);
        TextView tvFees = findViewById(R.id.tv_detail_fee_components);
        TextView tvResult = findViewById(R.id.tv_detail_living_cost_result);
        com.google.android.material.button.MaterialButton btnCalc = findViewById(R.id.btn_detail_open_calculator);
        if (card == null || kost == null || kost.getId() == null) return;

        long kostIdNum;
        try {
            kostIdNum = Long.parseLong(kost.getId());
        } catch (NumberFormatException e) {
            return;
        }

        card.setVisibility(View.VISIBLE);
        if (tvFees != null) {
            tvFees.setText("Memuat komponen utilitas kost...");
        }
        if (btnCalc != null) {
            btnCalc.setOnClickListener(v -> showLivingCostCalculatorDialog(kostIdNum, tvResult));
        }

        com.carikostkita.data.remote.SupabaseClient.getInstance()
                .createUtilityService()
                .listPublicKostFees(kostIdNum)
                .enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                    @Override
                    public void onResponse(
                            retrofit2.Call<com.google.gson.JsonObject> call,
                            retrofit2.Response<com.google.gson.JsonObject> response) {
                        if (isFinishing() || tvFees == null) return;
                        if (!response.isSuccessful() || response.body() == null) {
                            tvFees.setText("Komponen utilitas terpisah belum diatur pemilik. Anda tetap dapat menghitung estimasi biaya hidup bulanan.");
                            return;
                        }
                        com.google.gson.JsonArray arr = response.body().has("data") && response.body().get("data").isJsonArray()
                                ? response.body().getAsJsonArray("data") : null;
                        if (arr == null || arr.size() == 0) {
                            tvFees.setText("Komponen utilitas terpisah belum diatur pemilik. Gunakan tombol di bawah untuk simulasi total biaya hidup.");
                            return;
                        }
                        StringBuilder sb = new StringBuilder();
                        for (com.google.gson.JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            com.google.gson.JsonObject f = el.getAsJsonObject();
                            String fname = f.has("name") && !f.get("name").isJsonNull() ? f.get("name").getAsString() : "Biaya";
                            String btype = f.has("billing_type") && !f.get("billing_type").isJsonNull() ? f.get("billing_type").getAsString() : "FIXED_MONTHLY";
                            double amt = f.has("amount") && !f.get("amount").isJsonNull() ? f.get("amount").getAsDouble() : 0;
                            sb.append("• ").append(fname).append(": ");
                            if ("INCLUDED".equalsIgnoreCase(btype)) {
                                sb.append("Termasuk sewa");
                            } else {
                                sb.append(com.carikostkita.util.FormatUtil.formatRupiah(Math.round(amt)));
                            }
                            sb.append("\n");
                        }
                        tvFees.setText(sb.toString().trim());
                    }

                    @Override
                    public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                        if (isFinishing() || tvFees == null) return;
                        tvFees.setText("Gunakan kalkulator di bawah untuk mensimulasikan estimasi biaya hidup bulanan.");
                    }
                });
    }

    private void showLivingCostCalculatorDialog(long kostIdNum, TextView tvResult) {
        final String[] campuses = {"UNRI", "UIN", "UIR", "PCR", "UMRI", "UNILAK", "LP3I", "SUDIRMAN"};
        final String[] modes = {"TRANS_METRO", "MOTOR", "OJOL", "JALAN_KAKI"};
        final String[] modeLabels = {"Trans Metro Pekanbaru (Rp4rb/trip)", "Motor Pribadi (BBM)", "Ojek Online", "Jalan Kaki (Rp0)"};

        float d = getResources().getDisplayMetrics().density;
        android.widget.LinearLayout form = new android.widget.LinearLayout(this);
        form.setOrientation(android.widget.LinearLayout.VERTICAL);
        int pad = (int) (18 * d);
        form.setPadding(pad, (int) (8 * d), pad, 0);

        android.widget.Spinner spCampus = new android.widget.Spinner(this);
        spCampus.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, campuses));

        android.widget.Spinner spMode = new android.widget.Spinner(this);
        spMode.setAdapter(new android.widget.ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, modeLabels));

        android.widget.EditText etDays = new android.widget.EditText(this);
        etDays.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        etDays.setHint("Hari kuliah/kerja per bulan (default 22)");
        etDays.setText("22");

        android.widget.EditText etExtra = new android.widget.EditText(this);
        etExtra.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        etExtra.setHint("Estimasi makan & harian / bulan (Rp)");
        etExtra.setText("600000");

        form.addView(spCampus);
        form.addView(spMode);
        form.addView(etDays);
        form.addView(etExtra);

        new com.google.android.material.dialog.MaterialAlertDialogBuilder(this)
                .setTitle("Kalkulator Biaya Hidup Kost")
                .setView(form)
                .setPositiveButton("Hitung", (dlg, which) -> {
                    String campus = campuses[Math.max(0, spCampus.getSelectedItemPosition())];
                    String mode = modes[Math.max(0, spMode.getSelectedItemPosition())];
                    int days = 22;
                    double extra = 0;
                    try {
                        days = Math.min(31, Math.max(0, Integer.parseInt(etDays.getText().toString().trim())));
                    } catch (NumberFormatException ignored) {}
                    try {
                        extra = Math.max(0, Double.parseDouble(etExtra.getText().toString().trim()));
                    } catch (NumberFormatException ignored) {}

                    com.carikostkita.data.remote.dto.LivingCostCalculatorRequest req =
                            new com.carikostkita.data.remote.dto.LivingCostCalculatorRequest(kostIdNum, campus, mode, days, extra);
                    com.carikostkita.data.remote.SupabaseClient.getInstance()
                            .createUtilityService()
                            .calculateLivingCost(req)
                            .enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                                @Override
                                public void onResponse(
                                        retrofit2.Call<com.google.gson.JsonObject> call,
                                        retrofit2.Response<com.google.gson.JsonObject> response) {
                                    if (isFinishing() || !response.isSuccessful() || response.body() == null) {
                                        Toast.makeText(DetailKostActivity.this, "Gagal menghitung estimasi biaya.", Toast.LENGTH_SHORT).show();
                                        return;
                                    }
                                    com.google.gson.JsonObject data = response.body().has("data") && response.body().get("data").isJsonObject()
                                            ? response.body().getAsJsonObject("data") : null;
                                    if (data == null || tvResult == null) return;
                                    long rent = Math.round(data.has("base_rent") && !data.get("base_rent").isJsonNull() ? data.get("base_rent").getAsDouble() : 0);
                                    long util = Math.round(
                                            (data.has("mandatory_fees_total") && !data.get("mandatory_fees_total").isJsonNull() ? data.get("mandatory_fees_total").getAsDouble() : 0)
                                            + (data.has("optional_fees_total") && !data.get("optional_fees_total").isJsonNull() ? data.get("optional_fees_total").getAsDouble() : 0)
                                    );
                                    long trans = Math.round(data.has("estimated_transport_monthly") && !data.get("estimated_transport_monthly").isJsonNull() ? data.get("estimated_transport_monthly").getAsDouble() : 0);
                                    long total = Math.round(data.has("total_monthly_living_cost") && !data.get("total_monthly_living_cost").isJsonNull() ? data.get("total_monthly_living_cost").getAsDouble() : 0);
                                    String distText = data.has("campus_distance_km") && !data.get("campus_distance_km").isJsonNull()
                                            ? " (" + String.format(java.util.Locale.US, "%.1f km", data.get("campus_distance_km").getAsDouble()) + ")"
                                            : "";
                                    String summary = "Estimasi Total / Bulan: " + com.carikostkita.util.FormatUtil.formatRupiah(total)
                                            + "\n• Sewa: " + com.carikostkita.util.FormatUtil.formatRupiah(rent)
                                            + " | Utilitas: " + com.carikostkita.util.FormatUtil.formatRupiah(util)
                                            + "\n• Ongkos ke " + campus + distText + ": " + com.carikostkita.util.FormatUtil.formatRupiah(trans);
                                    tvResult.setText(summary);
                                    tvResult.setVisibility(View.VISIBLE);
                                }

                                @Override
                                public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                                    if (!isFinishing()) {
                                        Toast.makeText(DetailKostActivity.this, "Koneksi ke kalkulator bermasalah.", Toast.LENGTH_SHORT).show();
                                    }
                                }
                            });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    /** Fitur J (Iqbal): Muat indikator lingkungan, Halte Trans Metro Pekanbaru & fasilitas sekitar. */
    private void loadEnvironmentLandmarks(Kost kost) {
        View card = findViewById(R.id.card_detail_environment);
        TextView tvScore = findViewById(R.id.tv_detail_env_score);
        TextView tvBadges = findViewById(R.id.tv_detail_env_badges);
        TextView tvTmp = findViewById(R.id.tv_detail_env_tmp);
        TextView tvNearby = findViewById(R.id.tv_detail_env_nearby);
        if (card == null || kost == null || kost.getId() == null) return;

        long kostIdNum;
        try {
            kostIdNum = Long.parseLong(kost.getId());
        } catch (NumberFormatException e) {
            return;
        }

        com.carikostkita.data.remote.SupabaseClient.getInstance()
                .createLandmarkService()
                .getKostLandmarks(kostIdNum, 6.0, null, 15)
                .enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                    @Override
                    public void onResponse(
                            retrofit2.Call<com.google.gson.JsonObject> call,
                            retrofit2.Response<com.google.gson.JsonObject> response) {
                        if (isFinishing() || !response.isSuccessful() || response.body() == null) return;
                        com.google.gson.JsonObject data = response.body().has("data") && response.body().get("data").isJsonObject()
                                ? response.body().getAsJsonObject("data") : null;
                        if (data == null) return;
                        boolean coordsOk = data.has("coordinates_available") && data.get("coordinates_available").getAsBoolean();
                        if (!coordsOk) return;

                        card.setVisibility(View.VISIBLE);
                        int score = data.has("environment_score") && !data.get("environment_score").isJsonNull()
                                ? data.get("environment_score").getAsInt() : 0;
                        String envLabel = data.has("environment_label") && !data.get("environment_label").isJsonNull()
                                ? data.get("environment_label").getAsString() : "Terpetakan";
                        if (tvScore != null) {
                            tvScore.setText("Skor Lingkungan: " + score + "/100 • " + envLabel);
                        }

                        if (tvBadges != null && data.has("badges") && data.get("badges").isJsonArray()) {
                            com.google.gson.JsonArray badges = data.getAsJsonArray("badges");
                            if (badges.size() > 0) {
                                StringBuilder sb = new StringBuilder();
                                for (com.google.gson.JsonElement el : badges) {
                                    if (!el.isJsonObject()) continue;
                                    com.google.gson.JsonObject b = el.getAsJsonObject();
                                    String label = b.has("label") ? b.get("label").getAsString() : "";
                                    if (!label.isEmpty()) sb.append("✓ ").append(label).append("\n");
                                }
                                tvBadges.setText(sb.toString().trim());
                                tvBadges.setVisibility(View.VISIBLE);
                            }
                        }

                        if (tvTmp != null && data.has("nearest_tmp_stops") && data.get("nearest_tmp_stops").isJsonArray()) {
                            com.google.gson.JsonArray stops = data.getAsJsonArray("nearest_tmp_stops");
                            if (stops.size() > 0) {
                                StringBuilder sb = new StringBuilder("Halte Trans Metro Terdekat:\n");
                                com.google.gson.JsonObject firstStop = null;
                                for (com.google.gson.JsonElement el : stops) {
                                    if (!el.isJsonObject()) continue;
                                    com.google.gson.JsonObject s = el.getAsJsonObject();
                                    if (firstStop == null) firstStop = s;
                                    String name = s.has("name") ? s.get("name").getAsString() : "Halte TMP";
                                    double dist = s.has("distance_km") ? s.get("distance_km").getAsDouble() : 0;
                                    int walk = s.has("walking_minutes") ? s.get("walking_minutes").getAsInt() : 0;
                                    sb.append("• ").append(name)
                                            .append(" (").append(String.format(java.util.Locale.US, "%.1f km", dist))
                                            .append(", ~").append(walk).append(" mnt jalan kaki)\n");

                                    // Tambahkan marker Halte TMP ke miniMap OSMDroid
                                    if (miniMap != null && s.has("latitude") && s.has("longitude")) {
                                        double sLat = s.get("latitude").getAsDouble();
                                        double sLng = s.get("longitude").getAsDouble();
                                        org.osmdroid.views.overlay.Marker tmpMarker = new org.osmdroid.views.overlay.Marker(miniMap);
                                        tmpMarker.setPosition(new org.osmdroid.util.GeoPoint(sLat, sLng));
                                        tmpMarker.setIcon(ContextCompat.getDrawable(DetailKostActivity.this, R.drawable.ic_location_pin));
                                        tmpMarker.setAnchor(org.osmdroid.views.overlay.Marker.ANCHOR_CENTER, org.osmdroid.views.overlay.Marker.ANCHOR_BOTTOM);
                                        tmpMarker.setTitle(name);
                                        miniMap.getOverlays().add(tmpMarker);
                                    }
                                }
                                if (miniMap != null) miniMap.invalidate();
                                tvTmp.setText(sb.toString().trim());
                                tvTmp.setVisibility(View.VISIBLE);

                                com.google.android.material.button.MaterialButton btnRouteTmp = findViewById(R.id.btn_detail_route_tmp);
                                if (btnRouteTmp != null && firstStop != null && firstStop.has("latitude") && firstStop.has("longitude")) {
                                    final double tmpLat = firstStop.get("latitude").getAsDouble();
                                    final double tmpLng = firstStop.get("longitude").getAsDouble();
                                    final String tmpName = firstStop.has("name") ? firstStop.get("name").getAsString() : "Halte Trans Metro Pekanbaru";
                                    btnRouteTmp.setVisibility(View.VISIBLE);
                                    btnRouteTmp.setOnClickListener(v -> IntentHelper.openGoogleMaps(
                                            DetailKostActivity.this, tmpLat, tmpLng, tmpName
                                    ));
                                }
                            }
                        }

                        if (tvNearby != null && data.has("nearby_landmarks") && data.get("nearby_landmarks").isJsonArray()) {
                            com.google.gson.JsonArray items = data.getAsJsonArray("nearby_landmarks");
                            if (items.size() > 0) {
                                StringBuilder sb = new StringBuilder("Fasilitas Sekitar:\n");
                                int shown = 0;
                                for (com.google.gson.JsonElement el : items) {
                                    if (shown >= 5) break;
                                    if (!el.isJsonObject()) continue;
                                    com.google.gson.JsonObject lm = el.getAsJsonObject();
                                    String cat = lm.has("category") ? lm.get("category").getAsString() : "";
                                    if ("HALTE_TMP".equalsIgnoreCase(cat)) continue;
                                    String name = lm.has("name") ? lm.get("name").getAsString() : "";
                                    double dist = lm.has("distance_km") ? lm.get("distance_km").getAsDouble() : 0;
                                    sb.append("• ").append(name).append(" (")
                                            .append(String.format(java.util.Locale.US, "%.1f km", dist)).append(")\n");
                                    shown++;
                                }
                                if (shown > 0) {
                                    tvNearby.setText(sb.toString().trim());
                                    tvNearby.setVisibility(View.VISIBLE);
                                }
                            }
                        }
                    }

                    @Override
                    public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                        // Fail silently without disturbing v1 detail page
                    }
                });
    }

    private void loadPublicRooms(Kost kost) {
        View section = findViewById(R.id.layout_detail_rooms_section);
        android.widget.LinearLayout container = findViewById(R.id.layout_detail_rooms);
        TextView tvSummary = findViewById(R.id.tv_detail_rooms_summary);
        if (section == null || container == null || kost.getId() == null) return;

        com.carikostkita.data.remote.SupabaseClient.getInstance()
                .createKostService()
                .listPublicRooms(kost.getId())
                .enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                    @Override
                    public void onResponse(retrofit2.Call<com.google.gson.JsonObject> call,
                                           retrofit2.Response<com.google.gson.JsonObject> response) {
                        if (isFinishing() || !response.isSuccessful() || response.body() == null) {
                            return;
                        }
                        com.google.gson.JsonArray arr = response.body().getAsJsonArray("data");
                        if (arr == null || arr.size() == 0) {
                            section.setVisibility(View.GONE);
                            return;
                        }
                        container.removeAllViews();
                        int availableCount = 0;
                        float density = getResources().getDisplayMetrics().density;
                        int pad = (int) (12 * density);
                        int marginBottom = (int) (8 * density);

                        for (com.google.gson.JsonElement el : arr) {
                            if (!el.isJsonObject()) continue;
                            com.google.gson.JsonObject obj = el.getAsJsonObject();
                            String name = obj.has("name") && !obj.get("name").isJsonNull() ? obj.get("name").getAsString() : "Kamar";
                            String roomType = obj.has("room_type") && !obj.get("room_type").isJsonNull() ? obj.get("room_type").getAsString() : "Standar";
                            double price = obj.has("price") && !obj.get("price").isJsonNull() ? obj.get("price").getAsDouble() : kost.getHarga();
                            String status = obj.has("status") && !obj.get("status").isJsonNull() ? obj.get("status").getAsString() : "TERSEDIA";
                            if ("TERSEDIA".equalsIgnoreCase(status)) availableCount++;

                            com.google.android.material.card.MaterialCardView card =
                                    new com.google.android.material.card.MaterialCardView(DetailKostActivity.this);
                            android.widget.LinearLayout.LayoutParams cardLp = new android.widget.LinearLayout.LayoutParams(
                                    android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                                    android.widget.LinearLayout.LayoutParams.WRAP_CONTENT);
                            cardLp.bottomMargin = marginBottom;
                            card.setLayoutParams(cardLp);
                            card.setRadius(12 * density);
                            card.setCardElevation(0f);
                            card.setStrokeWidth((int) density);
                            card.setStrokeColor(ContextCompat.getColor(DetailKostActivity.this, R.color.border));
                            card.setCardBackgroundColor(ContextCompat.getColor(DetailKostActivity.this, R.color.surface));

                            android.widget.LinearLayout row = new android.widget.LinearLayout(DetailKostActivity.this);
                            row.setOrientation(android.widget.LinearLayout.HORIZONTAL);
                            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
                            row.setPadding(pad, pad, pad, pad);

                            android.widget.LinearLayout infoCol = new android.widget.LinearLayout(DetailKostActivity.this);
                            infoCol.setOrientation(android.widget.LinearLayout.VERTICAL);
                            android.widget.LinearLayout.LayoutParams infoLp = new android.widget.LinearLayout.LayoutParams(
                                    0, android.widget.LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
                            infoCol.setLayoutParams(infoLp);

                            TextView tvName = new TextView(DetailKostActivity.this);
                            tvName.setText(name + " • " + roomType);
                            tvName.setTextColor(ContextCompat.getColor(DetailKostActivity.this, R.color.text_primary));
                            tvName.setTextSize(14f);
                            tvName.setTypeface(null, android.graphics.Typeface.BOLD);

                            TextView tvPrice = new TextView(DetailKostActivity.this);
                            tvPrice.setText(com.carikostkita.util.FormatUtil.formatRupiah(Math.round(price)) + " / bulan");
                            tvPrice.setTextColor(ContextCompat.getColor(DetailKostActivity.this, R.color.primary));
                            tvPrice.setTextSize(13f);

                            infoCol.addView(tvName);
                            infoCol.addView(tvPrice);

                            TextView tvBadge = new TextView(DetailKostActivity.this);
                            String badgeText;
                            int bgRes;
                            int textColorRes;
                            if ("TERSEDIA".equalsIgnoreCase(status)) {
                                badgeText = "Tersedia";
                                bgRes = R.drawable.bg_badge_tersedia;
                                textColorRes = R.color.status_tersedia;
                            } else if ("BOOKING".equalsIgnoreCase(status)) {
                                badgeText = "Dipesan";
                                bgRes = R.drawable.bg_badge_penuh;
                                textColorRes = R.color.status_penuh;
                            } else if ("MAINTENANCE".equalsIgnoreCase(status)) {
                                badgeText = "Perbaikan";
                                bgRes = R.drawable.bg_badge_penuh;
                                textColorRes = R.color.status_penuh;
                            } else {
                                badgeText = "Terisi";
                                bgRes = R.drawable.bg_badge_penuh;
                                textColorRes = R.color.status_penuh;
                            }
                            tvBadge.setText(badgeText);
                            tvBadge.setBackgroundResource(bgRes);
                            tvBadge.setTextColor(ContextCompat.getColor(DetailKostActivity.this, textColorRes));
                            tvBadge.setTextSize(11f);
                            tvBadge.setTypeface(null, android.graphics.Typeface.BOLD);
                            int hPad = (int) (10 * density);
                            int vPad = (int) (4 * density);
                            tvBadge.setPadding(hPad, vPad, hPad, vPad);

                            row.addView(infoCol);
                            row.addView(tvBadge);
                            card.addView(row);
                            container.addView(card);
                        }

                        if (tvSummary != null) {
                            tvSummary.setText(availableCount + " dari " + arr.size() + " unit tersedia");
                        }
                        section.setVisibility(View.VISIBLE);
                    }

                    @Override
                    public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                        // Biarkan tersembunyi jika gagal memuat unit kamar agar tidak mengganggu detail utama
                    }
                });
    }

    private void renderRating(Kost kost) {
        TextView tv = findViewById(R.id.tv_detail_rating);
        if (tv == null) return;
        String label = kost.getRatingLabel();
        tv.setVisibility(label == null ? View.GONE : View.VISIBLE);
        if (label != null) tv.setText(label + " ulasan");
    }

    /** Kartu survei: status pengajuan saya, atau tombol untuk mengajukan jadwal baru. */
    private void setupSurvey(Kost kost) {
        View card = findViewById(R.id.card_detail_survey);
        com.google.android.material.button.MaterialButton btn = findViewById(R.id.btn_detail_survey);
        TextView title = findViewById(R.id.tv_detail_survey_title);
        TextView sub = findViewById(R.id.tv_detail_survey_sub);
        if (card == null || btn == null) return;
        boolean ownListing = kost.getOwnerId() != null && kost.getOwnerId().equals(sessionManager.getUserUid());
        if (sessionManager.isDeveloper() || ownListing || kost.getVerificationStatus() != com.carikostkita.data.model.KostVerificationStatus.APPROVED) {
            card.setVisibility(View.GONE);
            btn.setVisibility(View.GONE);
            return;
        }
        btn.setOnClickListener(v -> {
            if (!com.carikostkita.util.AuthPrompt.require(this, "Masuk untuk mengajukan jadwal survei ke pemilik.")) return;
            pickSurveySchedule(kost);
        });
        if (!sessionManager.isLoggedIn()) return;
        new com.carikostkita.data.repository.SurveyRepository(this).findMineForKost(kost.getId(),
                new DataCallback<com.carikostkita.data.model.SurveyRequest>() {
                    @Override
                    public void onSuccess(com.carikostkita.data.model.SurveyRequest s) {
                        if (s == null || isFinishing()) return;
                        if (s.isActive()) {
                            if (title != null) title.setText("Survei " + s.getStatusLabel().toLowerCase());
                            if (sub != null) sub.setText(formatJadwal(s.jadwal));
                            btn.setText("Lihat jadwal survei saya");
                            btn.setOnClickListener(v -> startActivity(new android.content.Intent(DetailKostActivity.this,
                                    com.carikostkita.ui.survey.SurveyListActivity.class)));
                        } else if (com.carikostkita.data.model.SurveyRequest.SELESAI.equals(s.status)) {
                            if (title != null) title.setText("Kamu sudah survei kost ini");
                            if (sub != null) sub.setText("Bagikan ulasan untuk membantu pencari lain.");
                        }
                    }

                    @Override
                    public void onError(String message) {
                        if (isFinishing()) return;
                        TextView sub = findViewById(R.id.tv_detail_survey_sub);
                        if (sub != null) {
                            sub.setText("Status survei belum dapat diperiksa. Anda tetap bisa mengajukan jadwal.");
                        }
                    }
                });
    }

    private void setupWaitlistButton(Kost kost) {
        if (btnDetailWaitlist == null) return;
        boolean isFull = kost.getStatus() == StatusKost.PENUH || (kost.hasRoomInfo() && kost.getKamarTersedia() <= 0);
        if (!isFull || kost.getId() == null) {
            btnDetailWaitlist.setVisibility(View.GONE);
            return;
        }
        btnDetailWaitlist.setVisibility(View.VISIBLE);
        com.carikostkita.data.remote.FastApiKostService api =
                com.carikostkita.data.remote.SupabaseClient.getInstance().createKostService();

        if (sessionManager != null && sessionManager.isLoggedIn()) {
            api.getWaitlistStatus(kost.getId()).enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                @Override
                public void onResponse(
                        retrofit2.Call<com.google.gson.JsonObject> call,
                        retrofit2.Response<com.google.gson.JsonObject> response) {
                    if (isFinishing() || !response.isSuccessful() || response.body() == null) return;
                    isWaitlisted = response.body().has("is_waiting")
                            && response.body().get("is_waiting").getAsBoolean();
                    btnDetailWaitlist.setText(isWaitlisted ? "Terdaftar di Waitlist (Batalkan)" : "Kabari Jika Tersedia");
                }

                @Override
                public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                    // Ignore status check error
                }
            });
        }

        btnDetailWaitlist.setOnClickListener(v -> {
            if (!com.carikostkita.util.AuthPrompt.require(DetailKostActivity.this,
                    "Masuk untuk mendaftar daftar tunggu kamar tersedia.")) {
                return;
            }
            btnDetailWaitlist.setEnabled(false);
            if (isWaitlisted) {
                api.cancelWaitlist(kost.getId()).enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                    @Override
                    public void onResponse(
                            retrofit2.Call<com.google.gson.JsonObject> call,
                            retrofit2.Response<com.google.gson.JsonObject> response) {
                        if (isFinishing()) return;
                        btnDetailWaitlist.setEnabled(true);
                        if (response.isSuccessful()) {
                            isWaitlisted = false;
                            btnDetailWaitlist.setText("Kabari Jika Tersedia");
                            Toast.makeText(DetailKostActivity.this, "Keluar dari daftar tunggu", Toast.LENGTH_SHORT).show();
                        } else {
                            Toast.makeText(DetailKostActivity.this, "Gagal memperbarui daftar tunggu", Toast.LENGTH_SHORT).show();
                        }
                    }

                    @Override
                    public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnDetailWaitlist.setEnabled(true);
                        Toast.makeText(DetailKostActivity.this, "Gagal menghubungi server", Toast.LENGTH_SHORT).show();
                    }
                });
            } else {
                com.google.gson.JsonObject body = new com.google.gson.JsonObject();
                try {
                    body.addProperty("kost_id", Long.parseLong(kost.getId()));
                } catch (NumberFormatException e) {
                    btnDetailWaitlist.setEnabled(true);
                    return;
                }
                api.joinWaitlist(body).enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                    @Override
                    public void onResponse(
                            retrofit2.Call<com.google.gson.JsonObject> call,
                            retrofit2.Response<com.google.gson.JsonObject> response) {
                        if (isFinishing()) return;
                        btnDetailWaitlist.setEnabled(true);
                        if (response.isSuccessful()) {
                            isWaitlisted = true;
                            btnDetailWaitlist.setText("Terdaftar di Waitlist (Batalkan)");
                            Toast.makeText(DetailKostActivity.this,
                                    "Berhasil masuk daftar tunggu. Kami akan mengabari jika kamar tersedia.",
                                    Toast.LENGTH_LONG).show();
                        } else {
                            Toast.makeText(DetailKostActivity.this, "Gagal mendaftar waitlist", Toast.LENGTH_SHORT).show();
                        }
                    }

                    @Override
                    public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                        if (isFinishing()) return;
                        btnDetailWaitlist.setEnabled(true);
                        Toast.makeText(DetailKostActivity.this, "Gagal menghubungi server", Toast.LENGTH_SHORT).show();
                    }
                });
            }
        });
    }

    private void setupCompareButton(Kost kost) {
        com.google.android.material.button.MaterialButton btnCompare = findViewById(R.id.btn_detail_compare);
        if (btnCompare == null) return;
        btnCompare.setOnClickListener(v -> {
            String uid = sessionManager != null ? sessionManager.getUserUid() : "";
            new com.carikostkita.data.repository.KostRepository(this).getAllActiveKost(
                    uid != null ? uid : "",
                    new DataCallback<java.util.List<Kost>>() {
                        @Override
                        public void onSuccess(java.util.List<Kost> data) {
                            if (isFinishing()) return;
                            java.util.List<Kost> others = new java.util.ArrayList<>();
                            if (data != null) {
                                for (Kost k : data) {
                                    if (k.getId() != null && !k.getId().equals(kost.getId())) {
                                        others.add(k);
                                    }
                                }
                            }
                            if (others.isEmpty()) {
                                Toast.makeText(DetailKostActivity.this, "Belum ada kost lain untuk dibandingkan.", Toast.LENGTH_SHORT).show();
                                return;
                            }
                            String[] labels = new String[others.size()];
                            for (int i = 0; i < others.size(); i++) {
                                Kost o = others.get(i);
                                labels[i] = o.getNamaKost() + " (" + com.carikostkita.util.FormatUtil.formatRupiah(o.getHarga()) + ")";
                            }
                            new com.google.android.material.dialog.MaterialAlertDialogBuilder(DetailKostActivity.this)
                                    .setTitle("Bandingkan dengan Kost Lain")
                                    .setItems(labels, (d, which) -> {
                                        java.util.ArrayList<String> ids = new java.util.ArrayList<>();
                                        ids.add(kost.getId());
                                        ids.add(others.get(which).getId());
                                        Intent i = new Intent(DetailKostActivity.this, com.carikostkita.ui.compare.CompareKostActivity.class);
                                        i.putStringArrayListExtra(com.carikostkita.ui.compare.CompareKostActivity.EXTRA_IDS, ids);
                                        startActivity(i);
                                    })
                                    .show();
                        }

                        @Override
                        public void onError(String message) {
                            if (!isFinishing()) {
                                Toast.makeText(DetailKostActivity.this, "Gagal memuat daftar kost: " + message, Toast.LENGTH_SHORT).show();
                            }
                        }
                    });
        });
    }

    private void setupBookingButton(Kost kost) {
        com.google.android.material.button.MaterialButton btnBook = findViewById(R.id.btn_detail_book);
        if (btnBook == null) return;
        btnBook.setVisibility(kost.isAvailable() ? View.VISIBLE : View.GONE);
        btnBook.setOnClickListener(v -> {
            if (!com.carikostkita.util.AuthPrompt.require(this, "mengajukan booking kamar kost")) return;
            long tomorrow = System.currentTimeMillis() + 86400000L;
            com.google.android.material.datepicker.CalendarConstraints constraints =
                    new com.google.android.material.datepicker.CalendarConstraints.Builder()
                            .setValidator(com.google.android.material.datepicker.DateValidatorPointForward.from(System.currentTimeMillis()))
                            .build();
            com.google.android.material.datepicker.MaterialDatePicker<Long> datePicker =
                    com.google.android.material.datepicker.MaterialDatePicker.Builder.datePicker()
                            .setTitleText("Pilih tanggal mulai masuk")
                            .setSelection(tomorrow)
                            .setCalendarConstraints(constraints)
                            .build();
            datePicker.addOnPositiveButtonClickListener(dateUtc -> {
                java.text.SimpleDateFormat isoFmt = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US);
                isoFmt.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
                String checkInDate = isoFmt.format(new java.util.Date(dateUtc));

                float d = getResources().getDisplayMetrics().density;
                android.widget.LinearLayout form = new android.widget.LinearLayout(this);
                form.setOrientation(android.widget.LinearLayout.VERTICAL);
                int pad = (int) (16 * d);
                form.setPadding(pad, (int) (8 * d), pad, 0);

                android.widget.EditText etMonths = new android.widget.EditText(this);
                etMonths.setHint("Durasi sewa (bulan), contoh: 1");
                etMonths.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
                etMonths.setText("1");

                android.widget.EditText etVoucher = new android.widget.EditText(this);
                etVoucher.setHint("Kode Voucher Promo (Segera Hadir — belum aktif)");
                etVoucher.setEnabled(false);

                com.google.android.material.button.MaterialButton btnCheckVoucher =
                        new com.google.android.material.button.MaterialButton(this, null, com.google.android.material.R.attr.materialButtonOutlinedStyle);
                btnCheckVoucher.setText("Promo Segera Hadir");
                btnCheckVoucher.setEnabled(false);
                android.widget.TextView tvVoucherStatus = new android.widget.TextView(this);
                tvVoucherStatus.setVisibility(View.GONE);
                tvVoucherStatus.setTextSize(12f);

                android.widget.EditText etNotes = new android.widget.EditText(this);
                etNotes.setHint("Catatan untuk pemilik (opsional)");

                form.addView(etMonths);
                form.addView(etVoucher);
                form.addView(btnCheckVoucher);
                form.addView(tvVoucherStatus);
                form.addView(etNotes);

                new com.google.android.material.dialog.MaterialAlertDialogBuilder(this)
                        .setTitle("Konfirmasi Booking (" + checkInDate + ")")
                        .setView(form)
                        .setPositiveButton("Kirim Booking", (dlg, w) -> {
                            int months = 1;
                            try {
                                months = Math.max(1, Integer.parseInt(etMonths.getText().toString().trim()));
                            } catch (Exception ignored) {}
                            com.google.gson.JsonObject body = new com.google.gson.JsonObject();
                            try {
                                body.addProperty("kost_id", Long.parseLong(kost.getId()));
                            } catch (Exception e) {
                                Toast.makeText(this, "ID kost tidak valid.", Toast.LENGTH_SHORT).show();
                                return;
                            }
                            body.addProperty("check_in_date", checkInDate);
                            body.addProperty("duration_months", months);
                            String note = etNotes.getText().toString().trim();
                            if (!note.isEmpty()) body.addProperty("notes", note);

                            com.carikostkita.data.remote.SupabaseClient.getInstance().createBookingService().createBooking(body)
                                    .enqueue(new retrofit2.Callback<com.google.gson.JsonObject>() {
                                        @Override
                                        public void onResponse(retrofit2.Call<com.google.gson.JsonObject> call,
                                                               retrofit2.Response<com.google.gson.JsonObject> response) {
                                            if (isFinishing()) return;
                                            if (response.isSuccessful()) {
                                                Toast.makeText(DetailKostActivity.this,
                                                        "Booking terkirim! Pantau status di Booking & Tagihan.",
                                                        Toast.LENGTH_LONG).show();
                                                startActivity(new Intent(DetailKostActivity.this,
                                                        com.carikostkita.ui.booking.BookingListActivity.class));
                                            } else {
                                                Toast.makeText(DetailKostActivity.this,
                                                        "Gagal mengirim booking (" + response.code() + ")",
                                                        Toast.LENGTH_SHORT).show();
                                            }
                                        }

                                        @Override
                                        public void onFailure(retrofit2.Call<com.google.gson.JsonObject> call, Throwable t) {
                                            if (isFinishing()) return;
                                            Toast.makeText(DetailKostActivity.this,
                                                    "Koneksi gagal: " + t.getMessage(),
                                                    Toast.LENGTH_SHORT).show();
                                        }
                                    });
                        })
                        .setNegativeButton("Batal", null)
                        .show();
            });
            datePicker.show(getSupportFragmentManager(), "booking_date");
        });
    }

    private void pickSurveySchedule(Kost kost) {
        new com.carikostkita.data.repository.SurveyRepository(this).listSlots(kost.getId(),
                new DataCallback<java.util.List<com.carikostkita.data.model.SurveySlot>>() {
                    @Override public void onSuccess(java.util.List<com.carikostkita.data.model.SurveySlot> slots) {
                        if (isFinishing()) return;
                        if (slots != null && !slots.isEmpty()) showSurveySlotPicker(kost, slots);
                        else pickManualSurveySchedule(kost);
                    }
                    @Override public void onError(String message) {
                        if (!isFinishing()) pickManualSurveySchedule(kost);
                    }
                });
    }

    private void showSurveySlotPicker(Kost kost, java.util.List<com.carikostkita.data.model.SurveySlot> slots) {
        String[] labels = new String[slots.size()];
        for (int i = 0; i < slots.size(); i++) {
            com.carikostkita.data.model.SurveySlot slot = slots.get(i);
            labels[i] = formatJadwal(slot.startsAt) + " sampai " + formatJadwal(slot.endsAt);
        }
        final int[] selected = {0};
        new MaterialAlertDialogBuilder(this)
                .setTitle("Pilih slot survei tersedia")
                .setSingleChoiceItems(labels, 0, (dialog, which) -> selected[0] = which)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Lanjut", (dialog, which) -> {
                    com.carikostkita.data.model.SurveySlot slot = slots.get(selected[0]);
                    AppDialogHelper.showInput(this, "Catatan untuk pemilik", "Opsional. Slot: " + labels[selected[0]],
                            "Contoh: saya datang berdua", "", "Ajukan Survei", note ->
                                    new com.carikostkita.data.repository.SurveyRepository(this).requestSlot(kost.getId(), slot.id, note,
                                            new DataCallback<com.carikostkita.data.model.SurveyRequest>() {
                                                @Override public void onSuccess(com.carikostkita.data.model.SurveyRequest ignored) {
                                                    AppDialogHelper.showSuccessDialog(DetailKostActivity.this, "Survei Diajukan", "Pemilik akan mengonfirmasi slot pilihanmu.");
                                                    setupSurvey(kost);
                                                }
                                                @Override public void onError(String message) {
                                                    AppDialogHelper.showError(DetailKostActivity.this, "Gagal Mengajukan Survei", message);
                                                }
                                            }));
                }).show();
    }

    /** Legacy-compatible fallback for kost owners that have not configured slots. */
    private void pickManualSurveySchedule(Kost kost) {
        long tomorrow = System.currentTimeMillis() + 86400000L;
        com.google.android.material.datepicker.CalendarConstraints constraints = new com.google.android.material.datepicker.CalendarConstraints.Builder()
                .setValidator(com.google.android.material.datepicker.DateValidatorPointForward.from(tomorrow - 86400000L))
                .build();
        com.google.android.material.datepicker.MaterialDatePicker<Long> datePicker =
                com.google.android.material.datepicker.MaterialDatePicker.Builder.datePicker()
                        .setTitleText("Pilih tanggal survei")
                        .setSelection(tomorrow)
                        .setCalendarConstraints(constraints)
                        .build();
        datePicker.addOnPositiveButtonClickListener(dateUtc -> {
            com.google.android.material.timepicker.MaterialTimePicker timePicker = new com.google.android.material.timepicker.MaterialTimePicker.Builder()
                    .setTimeFormat(com.google.android.material.timepicker.TimeFormat.CLOCK_24H)
                    .setHour(10).setMinute(0)
                    .setTitleText("Jam survei")
                    .build();
            timePicker.addOnPositiveButtonClickListener(v -> {
                java.util.Calendar utc = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
                utc.setTimeInMillis(dateUtc);
                java.util.Calendar local = java.util.Calendar.getInstance();
                local.set(utc.get(java.util.Calendar.YEAR), utc.get(java.util.Calendar.MONTH), utc.get(java.util.Calendar.DAY_OF_MONTH),
                        timePicker.getHour(), timePicker.getMinute(), 0);
                if (local.getTimeInMillis() <= System.currentTimeMillis()) {
                    Toast.makeText(this, "Pilih waktu yang belum lewat", Toast.LENGTH_SHORT).show();
                    return;
                }
                String iso = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).format(local.getTime());
                AppDialogHelper.showInput(this, "Catatan untuk pemilik",
                        "Opsional. Jadwal: " + formatJadwal(iso), "Contoh: saya datang berdua", "", "Ajukan Survei",
                        note -> new com.carikostkita.data.repository.SurveyRepository(this).request(kost.getId(), iso, note,
                                new DataCallback<com.carikostkita.data.model.SurveyRequest>() {
                                    @Override
                                    public void onSuccess(com.carikostkita.data.model.SurveyRequest r) {
                                        AppDialogHelper.showSuccessDialog(DetailKostActivity.this, "Survei Diajukan",
                                                "Pemilik akan mengonfirmasi jadwalmu. Kamu akan mendapat notifikasi saat statusnya berubah.");
                                        setupSurvey(kost);
                                    }

                                    @Override
                                    public void onError(String message) {
                                        AppDialogHelper.showError(DetailKostActivity.this, "Gagal Mengajukan Survei", message);
                                    }
                                }));
            });
            timePicker.show(getSupportFragmentManager(), "survey_time");
        });
        datePicker.show(getSupportFragmentManager(), "survey_date");
    }

    static String formatJadwal(String iso) {
        if (iso == null || iso.length() < 16) return "";
        try {
            java.util.Date d = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).parse(iso.length() > 25 ? iso.substring(0, 19) + "Z" : iso);
            if (d == null) return "";
            return new java.text.SimpleDateFormat("EEEE, d MMM yyyy • HH:mm", new Locale("in", "ID")).format(d);
        } catch (Exception e) {
            return iso.substring(0, 16).replace('T', ' ');
        }
    }

    private void loadReviews(Kost kost) {
        android.widget.LinearLayout container = findViewById(R.id.layout_detail_reviews);
        TextView btnWrite = findViewById(R.id.btn_detail_write_review);
        TextView title = findViewById(R.id.tv_detail_reviews_title);
        com.google.android.material.button.MaterialButton btnSeeAll = findViewById(R.id.btn_detail_see_all_reviews);
        if (container == null) return;
        loadReviewSummary(kost);
        com.carikostkita.data.repository.ReviewRepository repo = new com.carikostkita.data.repository.ReviewRepository(this);
        repo.list(kost.getId(), new DataCallback<java.util.List<com.carikostkita.data.model.Review>>() {
            @Override
            public void onSuccess(java.util.List<com.carikostkita.data.model.Review> list) {
                if (isFinishing()) return;
                container.removeAllViews();
                if (title != null && !list.isEmpty()) {
                    String trust = list.get(0).ownerTrustScore != null ? " · " + (list.get(0).ownerTrustLabel != null ? list.get(0).ownerTrustLabel : "Kepercayaan Pemilik") + " " + list.get(0).ownerTrustScore + "/100" : "";
                    title.setText("Ulasan Penghuni (" + list.size() + ")" + trust);
                }
                if (list.isEmpty()) {
                    TextView empty = new TextView(DetailKostActivity.this);
                    empty.setText("Belum ada ulasan. Ulasan hanya bisa ditulis oleh penghuni dengan sewa terverifikasi.");
                    empty.setTextColor(ContextCompat.getColor(DetailKostActivity.this, R.color.text_secondary));
                    empty.setTextSize(13);
                    container.addView(empty);
                    if (btnSeeAll != null) btnSeeAll.setVisibility(View.GONE);
                } else {
                    for (int i = 0; i < Math.min(5, list.size()); i++) {
                        addReviewRow(container, list.get(i));
                    }
                    if (btnSeeAll != null) {
                        btnSeeAll.setVisibility(View.VISIBLE);
                        btnSeeAll.setText("Lihat Semua & Filter Ulasan (" + list.size() + ")");
                        btnSeeAll.setOnClickListener(v -> showAllReviewsDialog(list));
                    }
                }
            }

            @Override
            public void onError(String message) {
                if (isFinishing()) return;
                container.removeAllViews();
                if (btnSeeAll != null) btnSeeAll.setVisibility(View.GONE);
                TextView emptyOrRetry = new TextView(DetailKostActivity.this);
                emptyOrRetry.setText("Belum ada ulasan yang dapat ditampilkan saat ini. Ketuk untuk muat ulang.");
                emptyOrRetry.setTextColor(ContextCompat.getColor(DetailKostActivity.this, R.color.text_secondary));
                emptyOrRetry.setTextSize(13);
                emptyOrRetry.setPadding(0, 8, 0, 8);
                emptyOrRetry.setOnClickListener(v -> loadReviews(kost));
                container.addView(emptyOrRetry);
            }
        });
        if (btnWrite == null || !sessionManager.isLoggedIn()) return;
        repo.canReview(kost.getId(), new DataCallback<Boolean>() {
            @Override
            public void onSuccess(Boolean can) {
                btnWrite.setVisibility(Boolean.TRUE.equals(can) ? View.VISIBLE : View.GONE);
                btnWrite.setOnClickListener(v -> showReviewDialog(kost));
            }

            @Override
            public void onError(String message) {
                if (!isFinishing()) btnWrite.setVisibility(View.GONE);
            }
        });
    }

    private void loadReviewSummary(Kost kost) {
        View card = findViewById(R.id.card_detail_review_summary);
        TextView tvBadge = findViewById(R.id.tv_review_summary_badge);
        TextView tvText = findViewById(R.id.tv_review_summary_text);
        TextView tvPros = findViewById(R.id.tv_review_summary_pros);
        TextView tvCons = findViewById(R.id.tv_review_summary_cons);
        if (card == null || kost == null || kost.getId() == null) return;
        long kostIdNum;
        try {
            kostIdNum = Long.parseLong(kost.getId());
        } catch (NumberFormatException e) {
            return;
        }
        com.carikostkita.data.remote.SupabaseClient.getInstance()
                .createAssistantService()
                .getReviewSummary(kostIdNum)
                .enqueue(new retrofit2.Callback<com.carikostkita.data.remote.dto.ReviewSummaryResponse>() {
                    @Override
                    public void onResponse(
                            retrofit2.Call<com.carikostkita.data.remote.dto.ReviewSummaryResponse> call,
                            retrofit2.Response<com.carikostkita.data.remote.dto.ReviewSummaryResponse> response) {
                        if (isFinishing() || !response.isSuccessful() || response.body() == null) return;
                        com.carikostkita.data.remote.dto.ReviewSummaryResponse s = response.body();
                        card.setVisibility(View.VISIBLE);
                        if (tvBadge != null) {
                            tvBadge.setText("gemini".equalsIgnoreCase(s.engine)
                                    ? "Ringkasan Pro & Kontra · Gemini AI"
                                    : "Ringkasan Pro & Kontra Ulasan");
                        }
                        if (tvText != null) {
                            tvText.setText(s.summaryText != null ? s.summaryText : "");
                        }
                        if (tvPros != null) {
                            if (s.pros != null && !s.pros.isEmpty()) {
                                StringBuilder sb = new StringBuilder("Kelebihan:\n");
                                for (String p : s.pros) sb.append("• ").append(p).append("\n");
                                tvPros.setText(sb.toString().trim());
                                tvPros.setVisibility(View.VISIBLE);
                            } else {
                                tvPros.setVisibility(View.GONE);
                            }
                        }
                        if (tvCons != null) {
                            if (s.cons != null && !s.cons.isEmpty()) {
                                StringBuilder sb = new StringBuilder("Catatan:\n");
                                for (String c : s.cons) sb.append("• ").append(c).append("\n");
                                tvCons.setText(sb.toString().trim());
                                tvCons.setVisibility(View.VISIBLE);
                            } else {
                                tvCons.setVisibility(View.GONE);
                            }
                        }
                    }

                    @Override
                    public void onFailure(
                            retrofit2.Call<com.carikostkita.data.remote.dto.ReviewSummaryResponse> call,
                            Throwable t) {
                        // Ringkasan ulasan bersifat opsional; jangan ganggu tampilan v1
                    }
                });
    }

    private void addReviewRow(android.widget.LinearLayout container, com.carikostkita.data.model.Review r) {
        View row = getLayoutInflater().inflate(R.layout.item_review, container, false);
        TextView reviewerName = row.findViewById(R.id.tv_review_name);
        reviewerName.setText((r.namaUser != null ? r.namaUser : "Penghuni") + (r.isVerifiedStay ? " · Penghuni Terverifikasi" : ""));
        StringBuilder stars = new StringBuilder();
        for (int k = 0; k < 5; k++) stars.append(k < r.rating ? "★" : "☆");
        ((TextView) row.findViewById(R.id.tv_review_stars)).setText(stars.toString());
        TextView body = row.findViewById(R.id.tv_review_body);
        body.setText(r.komentar != null ? r.komentar : "");
        body.setVisibility(r.komentar == null || r.komentar.isEmpty() ? View.GONE : View.VISIBLE);
        container.addView(row);
    }

    private void showAllReviewsDialog(java.util.List<com.carikostkita.data.model.Review> allReviews) {
        float density = getResources().getDisplayMetrics().density;
        int pad = (int) (16 * density);

        android.widget.LinearLayout root = new android.widget.LinearLayout(this);
        root.setOrientation(android.widget.LinearLayout.VERTICAL);
        root.setPadding(pad, (int) (8 * density), pad, pad);

        com.google.android.material.chip.ChipGroup chipGroup = new com.google.android.material.chip.ChipGroup(this);
        chipGroup.setSingleSelection(true);
        chipGroup.setSelectionRequired(true);

        String[] labels = {"Semua", "5★", "4★", "3★", "≤2★"};
        int[] filterValues = {0, 5, 4, 3, -2};

        android.widget.ScrollView scrollView = new android.widget.ScrollView(this);
        android.widget.LinearLayout.LayoutParams scrollLp = new android.widget.LinearLayout.LayoutParams(
                android.widget.LinearLayout.LayoutParams.MATCH_PARENT,
                (int) (360 * density));
        scrollLp.topMargin = (int) (10 * density);
        scrollView.setLayoutParams(scrollLp);

        android.widget.LinearLayout listContainer = new android.widget.LinearLayout(this);
        listContainer.setOrientation(android.widget.LinearLayout.VERTICAL);
        scrollView.addView(listContainer);

        Runnable[] renderFiltered = new Runnable[1];
        final int[] selectedFilter = {0};
        renderFiltered[0] = () -> {
            listContainer.removeAllViews();
            int count = 0;
            for (com.carikostkita.data.model.Review r : allReviews) {
                boolean match = selectedFilter[0] == 0
                        || (selectedFilter[0] == -2 ? r.rating <= 2 : r.rating == selectedFilter[0]);
                if (match) {
                    addReviewRow(listContainer, r);
                    count++;
                }
            }
            if (count == 0) {
                TextView empty = new TextView(this);
                empty.setText("Belum ada ulasan dengan rating ini.");
                empty.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
                empty.setTextSize(13f);
                empty.setPadding(0, (int) (16 * density), 0, (int) (16 * density));
                listContainer.addView(empty);
            }
        };

        for (int i = 0; i < labels.length; i++) {
            final int filterVal = filterValues[i];
            com.google.android.material.chip.Chip chip = new com.google.android.material.chip.Chip(this);
            chip.setText(labels[i]);
            chip.setCheckable(true);
            chip.setChecked(i == 0);
            chip.setOnClickListener(v -> {
                selectedFilter[0] = filterVal;
                renderFiltered[0].run();
            });
            chipGroup.addView(chip);
        }

        renderFiltered[0].run();
        root.addView(chipGroup);
        root.addView(scrollView);

        new com.google.android.material.dialog.MaterialAlertDialogBuilder(this)
                .setTitle("Semua Ulasan Penghuni (" + allReviews.size() + ")")
                .setView(root)
                .setPositiveButton("Tutup", null)
                .show();
    }

    private void showReviewDialog(Kost kost) {
        View view = getLayoutInflater().inflate(R.layout.dialog_write_review, null);
        android.widget.RatingBar bar = view.findViewById(R.id.rb_review);
        android.widget.RatingBar cleanliness = view.findViewById(R.id.rb_review_cleanliness);
        android.widget.RatingBar safety = view.findViewById(R.id.rb_review_safety);
        android.widget.RatingBar accuracy = view.findViewById(R.id.rb_review_accuracy);
        android.widget.RatingBar ownerResponse = view.findViewById(R.id.rb_review_owner_response);
        com.google.android.material.textfield.TextInputEditText et = view.findViewById(R.id.et_review);
        new MaterialAlertDialogBuilder(this)
                .setTitle("Ulasan untuk " + kost.getNamaKost())
                .setView(view)
                .setNegativeButton("Batal", null)
                .setPositiveButton("Kirim", (d, w) -> {
                    int rating = Math.round(bar.getRating());
                    if (rating < 1) {
                        Toast.makeText(this, "Pilih jumlah bintang", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String text = et.getText() != null ? et.getText().toString().trim() : "";
                    new com.carikostkita.data.repository.ReviewRepository(this).submit(kost.getId(), rating, text,
                            Math.round(cleanliness.getRating()), Math.round(safety.getRating()), Math.round(accuracy.getRating()), Math.round(ownerResponse.getRating()), new DataCallback<Boolean>() {
                        @Override
                        public void onSuccess(Boolean ok) {
                            Toast.makeText(DetailKostActivity.this, "Terima kasih atas ulasanmu", Toast.LENGTH_SHORT).show();
                            loadReviews(kost);
                        }

                        @Override
                        public void onError(String message) {
                            AppDialogHelper.showError(DetailKostActivity.this, "Ulasan Gagal Dikirim", message);
                        }
                    });
                })
                .show();
    }
}
