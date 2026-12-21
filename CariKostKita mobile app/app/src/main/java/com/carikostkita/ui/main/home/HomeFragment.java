package com.carikostkita.ui.main.home;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.Fragment;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import com.carikostkita.R;
import com.carikostkita.data.local.KostDiskCache;
import com.carikostkita.data.location.IndonesiaLocationData;
import com.carikostkita.data.location.UserLocationManager;
import com.carikostkita.data.model.Kost;
import com.carikostkita.data.model.TipeKost;
import com.carikostkita.data.repository.DataCallback;
import com.carikostkita.data.repository.KostRepository;
import com.carikostkita.ui.adapter.KostAdapter;
import com.carikostkita.ui.adapter.KostCarouselAdapter;
import com.carikostkita.ui.adapter.StoryFeedAdapter;
import com.carikostkita.ui.detail.DetailKostActivity;
import com.carikostkita.ui.story.StoryCommentsBottomSheet;
import com.carikostkita.ui.story.StoryComposerBottomSheet;
import com.carikostkita.ui.story.StoryFeedActivity;
import com.carikostkita.ui.location.LocationPickerBottomSheet;
import com.carikostkita.ui.main.MainActivity;
import com.carikostkita.ui.map.MapSearchActivity;
import com.carikostkita.util.AuthPrompt;
import com.carikostkita.util.ErrorMessages;
import com.carikostkita.util.GeoUtil;
import com.carikostkita.util.SessionManager;
import com.carikostkita.util.SkeletonHelper;
import com.carikostkita.util.TouchFeedbackUtil;
import com.carikostkita.util.UserAvatarHelper;
import com.carikostkita.util.ImageLoaderUtil;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.AdDto;
import com.carikostkita.data.remote.dto.AdListResponse;
import com.google.android.material.button.MaterialButton;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import android.net.Uri;
import retrofit2.Call;
import retrofit2.Callback;
import retrofit2.Response;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class HomeFragment extends Fragment implements KostAdapter.OnKostClickListener, KostCarouselAdapter.OnCarouselKostClickListener {

    private SwipeRefreshLayout swipeRefresh;
    private ImageView ivAvatar;
    private TextView tvSalam;
    private TextView tvGreeting;
    private TextView tvLocationLabel;
    private TextView tvSearchHint;
    private TextView tvDiscoveryAreaTitle;
    private TextView tvSectionNewTitle;
    private final TextView[] areaTitles = new TextView[4];
    private final TextView[] areaSubs = new TextView[4];
    private final String[] areas = new String[4];
    private UserLocationManager userLocationManager;
    private ActivityResultLauncher<String[]> locationPermissionLauncher;

    private TextView chipSemua, chipPutra, chipPutri, chipCampur;
    private TextView chipCampusAll, chipCampusUnri, chipCampusUir, chipCampusUin, chipCampusSudirman;
    private String selectedCampus = "ALL";
    private static final double LAT_UNRI = 0.4791, LNG_UNRI = 101.3789;
    private static final double LAT_UIR = 0.4431, LNG_UIR = 101.4552;
    private static final double LAT_UIN = 0.4578, LNG_UIN = 101.3655;
    private static final double LAT_SUDIRMAN = 0.5255, LNG_SUDIRMAN = 101.4475;
    private static final double CAMPUS_RADIUS_KM = 3.5;
    private View cardDynamicBannerAd;
    private ImageView ivDynamicBannerAd;
    private TextView tvAdBadgeLabel;
    private View bannerKamarKosong;
    private TextView tvBannerText;
    private View badgeNotification;

    private View layoutSkeleton;
    private View layoutHomeContent;
    private View layoutEmpty;
    private ImageView ivEmptyIcon;
    private TextView tvEmptyTitle;
    private TextView tvEmptyDesc;
    private TextView btnEmptyPrimary;
    private View layoutSectionTerjangkau;
    private View layoutSectionNew;

    private RecyclerView rvCarousel;
    private RecyclerView rvKost;
    private View btnHomeSeeAll;

    private ImageView ivHomeStoryMyAvatar;
    private TextView tvHomeStoriesEmpty;
    private RecyclerView rvHomeStories;

    private KostAdapter kostAdapter;
    private KostCarouselAdapter carouselAdapter;
    private StoryFeedAdapter homeStoryAdapter;
    private KostRepository kostRepository;
    private SessionManager sessionManager;

    private List<Kost> masterKostList = new ArrayList<>();
    private String selectedCategory = "SEMUA";
    private boolean hasLoadedOnce = false;

    /**
     * Beranda hanya menampilkan 10 kost terdekat sebagai cuplikan. Daftar
     * lengkap dibuka lewat tombol "Lihat selengkapnya" ke tab Cari; tidak ada
     * auto-load saat menggulir agar beranda tetap ringkas dan urutan terdekat
     * tidak berubah diam-diam.
     */
    private static final int HOME_PREVIEW_LIMIT = 10;
    private List<Kost> sortedKostList = new ArrayList<>();

    @Override
    public void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        locationPermissionLauncher = registerForActivityResult(
                new ActivityResultContracts.RequestMultiplePermissions(),
                result -> {
                    boolean fineGranted = Boolean.TRUE.equals(result.get(Manifest.permission.ACCESS_FINE_LOCATION));
                    boolean coarseGranted = Boolean.TRUE.equals(result.get(Manifest.permission.ACCESS_COARSE_LOCATION));
                    if (fineGranted || coarseGranted) {
                        detectDeviceLocation();
                    } else {
                        updateLocationUI();
                    }
                }
        );
    }

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_home, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);

        kostRepository = new KostRepository(requireContext());
        sessionManager = new SessionManager(requireContext());
        userLocationManager = UserLocationManager.getInstance(requireContext());

        swipeRefresh = view.findViewById(R.id.swipe_refresh_home);
        swipeRefresh.setColorSchemeResources(R.color.primary);
        ivAvatar = view.findViewById(R.id.iv_home_avatar);
        tvSalam = view.findViewById(R.id.tv_home_salam);
        tvGreeting = view.findViewById(R.id.tv_home_greeting);
        tvLocationLabel = view.findViewById(R.id.tv_home_location_label);
        tvSearchHint = view.findViewById(R.id.tv_home_search_hint);
        tvDiscoveryAreaTitle = view.findViewById(R.id.tv_home_discovery_area_title);
        badgeNotification = view.findViewById(R.id.badge_home_notification);

        // Siluet & ornamen header mengikuti sudut melengkung background
        View header = view.findViewById(R.id.header_home_banner);
        if (header != null) header.setClipToOutline(true);

        View layoutLocationChip = view.findViewById(R.id.layout_home_location_chip);
        if (layoutLocationChip != null) {
            layoutLocationChip.setOnClickListener(v -> showLocationPicker());
            TouchFeedbackUtil.attachPress(layoutLocationChip);
        }

        chipSemua = view.findViewById(R.id.chip_home_semua);
        chipPutra = view.findViewById(R.id.chip_home_putra);
        chipPutri = view.findViewById(R.id.chip_home_putri);
        chipCampur = view.findViewById(R.id.chip_home_campur);

        chipCampusAll = view.findViewById(R.id.chip_campus_all);
        chipCampusUnri = view.findViewById(R.id.chip_campus_unri);
        chipCampusUir = view.findViewById(R.id.chip_campus_uir);
        chipCampusUin = view.findViewById(R.id.chip_campus_uin);
        chipCampusSudirman = view.findViewById(R.id.chip_campus_sudirman);

        cardDynamicBannerAd = view.findViewById(R.id.card_dynamic_banner_ad);
        ivDynamicBannerAd = view.findViewById(R.id.iv_dynamic_banner_ad);
        tvAdBadgeLabel = view.findViewById(R.id.tv_ad_badge_label);

        bannerKamarKosong = view.findViewById(R.id.banner_kamar_kosong);
        tvBannerText = view.findViewById(R.id.tv_banner_text);

        layoutSkeleton = view.findViewById(R.id.skeleton_home);
        layoutHomeContent = view.findViewById(R.id.layout_home_content);
        layoutEmpty = view.findViewById(R.id.layout_home_empty);
        ivEmptyIcon = view.findViewById(R.id.iv_home_empty_icon);
        tvEmptyTitle = view.findViewById(R.id.tv_home_empty_title);
        tvEmptyDesc = view.findViewById(R.id.tv_home_empty_desc);
        btnEmptyPrimary = view.findViewById(R.id.btn_home_empty_expand);
        layoutSectionTerjangkau = view.findViewById(R.id.layout_section_terjangkau);
        layoutSectionNew = view.findViewById(R.id.layout_section_new);
        tvSectionNewTitle = view.findViewById(R.id.tv_home_section_new_title);

        rvCarousel = view.findViewById(R.id.rv_home_carousel);
        rvKost = view.findViewById(R.id.rv_home_kost);

        int[] titleIds = {R.id.tv_area_1_title, R.id.tv_area_2_title, R.id.tv_area_3_title, R.id.tv_area_4_title};
        int[] subIds = {R.id.tv_area_1_sub, R.id.tv_area_2_sub, R.id.tv_area_3_sub, R.id.tv_area_4_sub};
        int[] cardIds = {R.id.card_area_bukit_raya, R.id.card_area_tangkerang, R.id.card_area_marpoyan, R.id.card_area_simpang_tiga};
        for (int i = 0; i < 4; i++) {
            areaTitles[i] = view.findViewById(titleIds[i]);
            areaSubs[i] = view.findViewById(subIds[i]);
            final int idx = i;
            View card = view.findViewById(cardIds[i]);
            if (card != null) card.setOnClickListener(v -> openMapWithQuery(areas[idx]));
        }

        View btnEmptyMap = view.findViewById(R.id.btn_home_empty_map);
        if (btnEmptyMap != null) btnEmptyMap.setOnClickListener(v -> openMapWithQuery(""));

        refreshUserProfile();
        if (ivAvatar != null) {
            ivAvatar.setOnClickListener(v -> {
                if (getActivity() instanceof MainActivity) {
                    ((MainActivity) getActivity()).navigateToProfile();
                }
            });
        }

        View btnNotification = view.findViewById(R.id.btn_home_notification);
        if (btnNotification != null) {
            btnNotification.setOnClickListener(v -> {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk melihat pusat notifikasi.")) return;
                startActivity(new Intent(requireContext(), com.carikostkita.ui.main.NotificationActivity.class));
                requireActivity().overridePendingTransition(R.anim.slide_in_right, R.anim.slide_out_left);
            });
            TouchFeedbackUtil.attachPress(btnNotification);
        }

        // Search bar Beranda membuka tab Cari: satu tempat pencarian untuk seluruh aplikasi
        View mockSearch = view.findViewById(R.id.layout_mock_search);
        if (mockSearch != null) {
            mockSearch.setOnClickListener(v -> openSearchTab(null));
            TouchFeedbackUtil.attachPress(mockSearch);
        }
        View btnMap = view.findViewById(R.id.btn_home_filter_trigger);
        if (btnMap != null) {
            btnMap.setOnClickListener(v -> openMapWithQuery(""));
            TouchFeedbackUtil.attachPress(btnMap);
        }

        setupTrustCards(view);

        carouselAdapter = new KostCarouselAdapter(this);
        rvCarousel.setLayoutManager(new LinearLayoutManager(requireContext(), LinearLayoutManager.HORIZONTAL, false));
        // Height of the carousel is wrap_content: it changes when a card with
        // a different content height is bound, so the RecyclerView size is
        // NOT fixed. setHasFixedSize(true) would be wrong here (and lint
        // rejects it for a wrap_content scrolling dimension).
        rvCarousel.setItemViewCacheSize(6);
        rvCarousel.setAdapter(carouselAdapter);

        kostAdapter = new KostAdapter(this);
        kostAdapter.setHorizontalMode(true);
        rvKost.setLayoutManager(new LinearLayoutManager(requireContext(), LinearLayoutManager.HORIZONTAL, false));
        rvKost.setNestedScrollingEnabled(false);
        rvKost.setItemViewCacheSize(10);
        rvKost.setAdapter(kostAdapter);

        setupHomeStoriesSection(view);

        btnHomeSeeAll = view.findViewById(R.id.btn_home_see_all);
        if (btnHomeSeeAll != null) btnHomeSeeAll.setOnClickListener(v -> openSearchTab(null));

        chipSemua.setOnClickListener(v -> filterByCategory("SEMUA"));
        chipPutra.setOnClickListener(v -> filterByCategory("PUTRA"));
        chipPutri.setOnClickListener(v -> filterByCategory("PUTRI"));
        chipCampur.setOnClickListener(v -> filterByCategory("CAMPUR"));

        if (chipCampusAll != null) chipCampusAll.setOnClickListener(v -> filterByCampus("ALL"));
        if (chipCampusUnri != null) chipCampusUnri.setOnClickListener(v -> filterByCampus("UNRI"));
        if (chipCampusUir != null) chipCampusUir.setOnClickListener(v -> filterByCampus("UIR"));
        if (chipCampusUin != null) chipCampusUin.setOnClickListener(v -> filterByCampus("UIN"));
        if (chipCampusSudirman != null) chipCampusSudirman.setOnClickListener(v -> filterByCampus("SUDIRMAN"));
        View chipSmartMatch = view.findViewById(R.id.chip_smart_match);
        if (chipSmartMatch != null) chipSmartMatch.setOnClickListener(v -> showSmartMatchDialog());

        if (bannerKamarKosong != null) {
            bannerKamarKosong.setOnClickListener(v -> openSearchTab("AVAILABLE"));
        }

        View bannerRoommate = view.findViewById(R.id.banner_roommate_community);
        if (bannerRoommate != null) {
            bannerRoommate.setOnClickListener(v -> {
                Intent intent = new Intent(requireContext(), com.carikostkita.ui.roommate.RoommateActivity.class);
                startActivity(intent);
            });
        }

        View btnSeeAllTerjangkau = view.findViewById(R.id.btn_see_all_terjangkau);
        View btnSeeAllNew = view.findViewById(R.id.btn_see_all_new);
        if (btnSeeAllTerjangkau != null) btnSeeAllTerjangkau.setOnClickListener(v -> openSearchTab("SORT_CHEAPEST"));
        if (btnSeeAllNew != null) btnSeeAllNew.setOnClickListener(v -> openSearchTab(null));

        swipeRefresh.setOnRefreshListener(() -> {
            loadData(false);
            loadHomeStories();
        });

        loadData(true);
        loadHomeStories();

        // Lokasi tidak dipaksa: izin hanya diminta saat pengguna memilihnya
        updateLocationUI();
        if (sessionManager.hasLocationSaved()) {
            updateDiscoveryArea(sessionManager.getUserSelectedCity());
        } else if (userLocationManager.hasLocationPermission()) {
            detectDeviceLocation();
        } else {
            updateDiscoveryArea(null);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        refreshUserProfile();
        // Sinkronkan status favorit yang mungkin berubah di tab/halaman lain tanpa skeleton
        if (hasLoadedOnce) loadData(false);
    }

    private void bindTrustCard(View card, int icon, String title, String desc, View.OnClickListener onClick) {
        if (card == null) return;
        ImageView iv = card.findViewById(R.id.iv_trust_icon);
        TextView tvTitle = card.findViewById(R.id.tv_trust_title);
        TextView tvDesc = card.findViewById(R.id.tv_trust_desc);
        if (iv != null) iv.setImageResource(icon);
        if (tvTitle != null) tvTitle.setText(title);
        if (tvDesc != null) tvDesc.setText(desc);
        card.setContentDescription(title + ". " + desc);
        card.setOnClickListener(onClick);
        TouchFeedbackUtil.attachPress(card);
    }

    private void setupTrustCards(View root) {
        bindTrustCard(root.findViewById(R.id.trust_card_verified), R.drawable.ic_verified,
                "Terverifikasi", "Dicek tim sebelum tampil",
                v -> com.carikostkita.util.AppInfoSheets.showAbout(requireContext()));
        bindTrustCard(root.findViewById(R.id.trust_card_chat), R.drawable.ic_nav_chat,
                "Chat langsung", "Tanpa perantara & komisi", v -> {
                    if (!AuthPrompt.require(requireContext(), "Masuk untuk chat langsung dengan pemilik kost.")) return;
                    if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).navigateToChat();
                });
        bindTrustCard(root.findViewById(R.id.trust_card_map), R.drawable.ic_map,
                "Lewat peta", "Lihat jarak dari lokasimu", v -> openMapWithQuery(""));
    }

    private void refreshUserProfile() {
        if (!isAdded()) return;
        if (tvSalam != null) tvSalam.setText(greetingForNow());
        if (sessionManager != null && sessionManager.isLoggedIn()) {
            if (tvGreeting != null) tvGreeting.setText(firstName(sessionManager.getUserName()));
            if (ivAvatar != null) UserAvatarHelper.loadAvatar(ivAvatar, sessionManager.getUserAvatar());
        } else {
            if (tvGreeting != null) tvGreeting.setText("Pencari Kost");
            if (ivAvatar != null) UserAvatarHelper.loadAvatar(ivAvatar, null);
        }
    }

    private static String greetingForNow() {
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (hour < 11) return "Selamat pagi,";
        if (hour < 15) return "Selamat siang,";
        if (hour < 19) return "Selamat sore,";
        return "Selamat malam,";
    }

    private static String firstName(String fullName) {
        if (fullName == null || fullName.trim().isEmpty()) return "Pencari Kost";
        String[] parts = fullName.trim().split("\\s+");
        return parts[0];
    }

    private void loadData(boolean showSkeleton) {
        long startTime = SkeletonHelper.markStart();

        // 1. Tampilkan data dari disk cache secara non-blocking di background thread jika ada
        if (!hasLoadedOnce && getContext() != null) {
            KostDiskCache.loadAsync(requireContext(), cached -> {
                if (!isAdded()) return;
                if (!hasLoadedOnce && cached != null && !cached.isEmpty()) {
                    onDataLoaded(cached);
                }
            });
        }

        if (showSkeleton && !swipeRefresh.isRefreshing()) {
            if (layoutSkeleton != null) layoutSkeleton.setVisibility(View.VISIBLE);
            if (layoutHomeContent != null) layoutHomeContent.setVisibility(View.GONE);
        }

        loadDynamicPromoBanner();

        kostRepository.getAllActiveKost(sessionManager.getUserUid(), new DataCallback<List<Kost>>() {
            @Override
            public void onSuccess(List<Kost> allKost) {
                SkeletonHelper.complete(startTime, () -> onDataLoaded(allKost));
            }

            @Override
            public void onError(String message) {
                SkeletonHelper.complete(startTime, () -> onErrorLoaded(message));
            }
        });
    }

    private void loadDynamicPromoBanner() {
        if (cardDynamicBannerAd == null) return;
        try {
            SupabaseClient.getInstance().createSettingsService().getActiveAds().enqueue(new Callback<AdListResponse>() {
                @Override
                public void onResponse(Call<AdListResponse> call, Response<AdListResponse> response) {
                    if (!isAdded() || getContext() == null) return;
                    if (response.isSuccessful() && response.body() != null && response.body().data != null) {
                        AdDto targetBanner = null;
                        for (AdDto ad : response.body().data) {
                            if (ad == null || ad.imageUrl == null || ad.imageUrl.trim().isEmpty()) continue;
                            String type = ad.adType != null ? ad.adType.toLowerCase() : "";
                            boolean isPopup = type.contains("popup") || (ad.position != null && ad.position.equalsIgnoreCase("Popup"));
                            String plat = ad.platform != null ? ad.platform.toLowerCase() : "";
                            boolean forMobile = plat.isEmpty() || plat.contains("mobile") || plat.contains("semua") || plat.contains("all");

                            if (!isPopup && forMobile) {
                                targetBanner = ad;
                                break;
                            }
                        }

                        if (targetBanner != null) {
                            final AdDto finalAd = targetBanner;
                            cardDynamicBannerAd.setVisibility(View.VISIBLE);
                            ImageLoaderUtil.loadImage(ivDynamicBannerAd, finalAd.imageUrl);
                            if (tvAdBadgeLabel != null) {
                                String label = (finalAd.title != null && !finalAd.title.trim().isEmpty()) ? finalAd.title : "Promosi";
                                if (label.length() > 24) label = label.substring(0, 24) + "...";
                                tvAdBadgeLabel.setText(label);
                            }
                            cardDynamicBannerAd.setOnClickListener(v -> {
                                if (finalAd.targetUrl != null && !finalAd.targetUrl.trim().isEmpty()) {
                                    String url = finalAd.targetUrl.trim();
                                    if (!url.startsWith("http://") && !url.startsWith("https://")) {
                                        url = "https://" + url;
                                    }
                                    try {
                                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                                        startActivity(intent);
                                    } catch (Exception e) {
                                        Toast.makeText(getContext(), "Tidak dapat membuka tautan promo", Toast.LENGTH_SHORT).show();
                                    }
                                }
                            });
                        } else {
                            cardDynamicBannerAd.setVisibility(View.GONE);
                        }
                    } else {
                        cardDynamicBannerAd.setVisibility(View.GONE);
                    }
                }

                @Override
                public void onFailure(Call<AdListResponse> call, Throwable t) {
                    if (isAdded() && cardDynamicBannerAd != null) {
                        cardDynamicBannerAd.setVisibility(View.GONE);
                    }
                }
            });
        } catch (Exception ignored) {
            if (cardDynamicBannerAd != null) cardDynamicBannerAd.setVisibility(View.GONE);
        }
    }

    private void showContent() {
        if (layoutSkeleton != null) layoutSkeleton.setVisibility(View.GONE);
        if (layoutHomeContent != null) layoutHomeContent.setVisibility(View.VISIBLE);
        swipeRefresh.setRefreshing(false);
    }

    private void onDataLoaded(List<Kost> allKost) {
        if (!isAdded()) return;
        hasLoadedOnce = true;
        showContent();

        masterKostList = (allKost != null) ? allKost : new ArrayList<>();

        if (masterKostList.isEmpty()) {
            showEmptyState(false, null);
            return;
        }

        layoutEmpty.setVisibility(View.GONE);
        rvKost.setVisibility(View.VISIBLE);
        if (bannerKamarKosong != null) bannerKamarKosong.setVisibility(View.VISIBLE);
        if (layoutSectionTerjangkau != null) layoutSectionTerjangkau.setVisibility(View.VISIBLE);
        if (layoutSectionNew != null) layoutSectionNew.setVisibility(View.VISIBLE);

        int countPutri = 0, countPutra = 0, countCampur = 0, availableKost = 0;
        for (Kost k : masterKostList) {
            if (k.getTipeKost() == TipeKost.PUTRI) countPutri++;
            else if (k.getTipeKost() == TipeKost.PUTRA) countPutra++;
            else if (k.getTipeKost() == TipeKost.CAMPUR) countCampur++;
            if (k.isAvailable()) availableKost++;
        }

        chipSemua.setText("Semua");
        chipPutra.setText("Putra");
        chipPutri.setText("Putri");
        chipCampur.setText("Campur");

        if (tvBannerText != null) {
            tvBannerText.setText(availableKost > 0
                    ? "Kamar kosong tersedia minggu ini"
                    : "Semua kost sedang penuh. Simpan favorit untuk memantau.");
        }

        List<Kost> affordableList = new ArrayList<>(masterKostList);
        Collections.sort(affordableList, Comparator.comparingDouble(Kost::getHarga));
        carouselAdapter.submitList(new ArrayList<>(affordableList.subList(0, Math.min(6, affordableList.size()))));

        applyCategoryFilter();
    }

    /** Empty state & error state memakai kartu yang sama dengan isi yang berbeda. */
    private void showEmptyState(boolean isError, String errorMessage) {
        layoutEmpty.setVisibility(View.VISIBLE);
        rvKost.setVisibility(View.GONE);
        if (btnHomeSeeAll != null) btnHomeSeeAll.setVisibility(View.GONE);
        if (bannerKamarKosong != null) bannerKamarKosong.setVisibility(View.GONE);
        if (layoutSectionTerjangkau != null) layoutSectionTerjangkau.setVisibility(View.GONE);
        if (layoutSectionNew != null) layoutSectionNew.setVisibility(View.GONE);
        chipSemua.setText("Semua");
        chipPutra.setText("Putra");
        chipPutri.setText("Putri");
        chipCampur.setText("Campur");

        if (isError) {
            if (ivEmptyIcon != null) ivEmptyIcon.setImageResource(ErrorMessages.isOffline(errorMessage) ? R.drawable.ic_error_circle : R.drawable.ic_warning);
            if (tvEmptyTitle != null) tvEmptyTitle.setText(ErrorMessages.isOffline(errorMessage) ? "Kamu Sedang Offline" : "Gagal Memuat Kost");
            if (tvEmptyDesc != null) tvEmptyDesc.setText(errorMessage);
            if (btnEmptyPrimary != null) {
                btnEmptyPrimary.setText("Coba Lagi");
                btnEmptyPrimary.setOnClickListener(v -> loadData(true));
            }
        } else {
            String city = userLocationManager.getActiveCity();
            if (ivEmptyIcon != null) ivEmptyIcon.setImageResource(R.drawable.il_empty_kost);
            if (tvEmptyTitle != null) tvEmptyTitle.setText("Belum Ada Kost Tersedia");
            if (tvEmptyDesc != null) {
                tvEmptyDesc.setText("Belum ada kost terverifikasi" + (city != null && !city.isEmpty() ? " di " + city : "")
                        + ". Kost baru tampil di sini setelah lolos verifikasi tim CariKostKita.");
            }
            if (btnEmptyPrimary != null) {
                btnEmptyPrimary.setText("Ganti Lokasi");
                btnEmptyPrimary.setOnClickListener(v -> showLocationPicker());
            }
        }
    }

    private void filterByCategory(String category) {
        selectedCategory = category;
        updateChipsVisual();
        applyCategoryFilter();
    }

    private void showSmartMatchDialog() {
        if (getContext() == null) return;
        float d = getResources().getDisplayMetrics().density;
        android.widget.LinearLayout form = new android.widget.LinearLayout(requireContext());
        form.setOrientation(android.widget.LinearLayout.VERTICAL);
        int pad = (int) (16 * d);
        form.setPadding(pad, (int) (8 * d), pad, 0);

        android.widget.EditText etBudget = new android.widget.EditText(requireContext());
        etBudget.setHint("Budget maksimal/bulan (contoh: 900000)");
        etBudget.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);

        android.widget.Spinner spCampus = new android.widget.Spinner(requireContext());
        String[] campuses = {"Semua Kampus", "UNRI", "UIR", "UIN", "SUDIRMAN"};
        spCampus.setAdapter(new android.widget.ArrayAdapter<>(
                requireContext(), android.R.layout.simple_spinner_dropdown_item, campuses));

        android.widget.Spinner spCat = new android.widget.Spinner(requireContext());
        String[] cats = {"Semua Tipe", "PUTRA", "PUTRI", "CAMPUR"};
        spCat.setAdapter(new android.widget.ArrayAdapter<>(
                requireContext(), android.R.layout.simple_spinner_dropdown_item, cats));

        form.addView(etBudget);
        form.addView(spCampus);
        form.addView(spCat);

        new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                .setTitle("Smart Match Rekomendasi Kost")
                .setView(form)
                .setPositiveButton("Cari Rekomendasi", (dlg, w) -> {
                    Double maxBudget = null;
                    String rawB = etBudget.getText().toString().trim();
                    if (!rawB.isEmpty()) {
                        try { maxBudget = Double.parseDouble(rawB); } catch (Exception ignored) {}
                    }
                    String campus = spCampus.getSelectedItemPosition() > 0 ? campuses[spCampus.getSelectedItemPosition()] : null;
                    String cat = spCat.getSelectedItemPosition() > 0 ? cats[spCat.getSelectedItemPosition()] : null;
                    SupabaseClient.getInstance().createKostService().smartMatch(maxBudget, campus, cat, 8)
                            .enqueue(new Callback<com.google.gson.JsonObject>() {
                                @Override
                                public void onResponse(Call<com.google.gson.JsonObject> call,
                                                       Response<com.google.gson.JsonObject> response) {
                                    if (!isAdded() || !response.isSuccessful() || response.body() == null) {
                                        if (isAdded()) Toast.makeText(requireContext(), "Gagal memuat rekomendasi.", Toast.LENGTH_SHORT).show();
                                        return;
                                    }
                                    com.google.gson.JsonArray arr = response.body().getAsJsonArray("data");
                                    if (arr == null || arr.size() == 0) {
                                        Toast.makeText(requireContext(), "Belum ada kost yang cocok dengan kriteria.", Toast.LENGTH_SHORT).show();
                                        return;
                                    }
                                    String[] items = new String[arr.size()];
                                    String[] ids = new String[arr.size()];
                                    for (int i = 0; i < arr.size(); i++) {
                                        com.google.gson.JsonObject o = arr.get(i).getAsJsonObject();
                                        ids[i] = o.has("id") ? o.get("id").getAsString() : "";
                                        String name = o.has("name") && !o.get("name").isJsonNull() ? o.get("name").getAsString() : "Kost";
                                        double price = o.has("harga") && !o.get("harga").isJsonNull() ? o.get("harga").getAsDouble() : 0;
                                        double score = o.has("match_score") && !o.get("match_score").isJsonNull() ? o.get("match_score").getAsDouble() : 0;
                                        items[i] = name + " • " + com.carikostkita.util.FormatUtil.formatRupiah(Math.round(price)) + " (Skor " + Math.round(score) + ")";
                                    }
                                    new com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext())
                                            .setTitle("Rekomendasi Terbaik Untukmu")
                                            .setItems(items, (d2, which) -> {
                                                if (!ids[which].isEmpty()) {
                                                    startActivity(new Intent(requireContext(), DetailKostActivity.class).putExtra("kost_id", ids[which]));
                                                }
                                            })
                                            .setNegativeButton("Tutup", null)
                                            .show();
                                }

                                @Override
                                public void onFailure(Call<com.google.gson.JsonObject> call, Throwable t) {
                                    if (isAdded()) Toast.makeText(requireContext(), "Koneksi gagal: " + t.getMessage(), Toast.LENGTH_SHORT).show();
                                }
                            });
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    private void filterByCampus(String campus) {
        selectedCampus = campus;
        updateCampusChipsVisual();
        applyCategoryFilter();
    }

    private void updateChipsVisual() {
        setChipStyle(chipSemua, "SEMUA".equals(selectedCategory));
        setChipStyle(chipPutra, "PUTRA".equals(selectedCategory));
        setChipStyle(chipPutri, "PUTRI".equals(selectedCategory));
        setChipStyle(chipCampur, "CAMPUR".equals(selectedCategory));
    }

    private void updateCampusChipsVisual() {
        setChipStyle(chipCampusAll, "ALL".equals(selectedCampus));
        setChipStyle(chipCampusUnri, "UNRI".equals(selectedCampus));
        setChipStyle(chipCampusUir, "UIR".equals(selectedCampus));
        setChipStyle(chipCampusUin, "UIN".equals(selectedCampus));
        setChipStyle(chipCampusSudirman, "SUDIRMAN".equals(selectedCampus));
    }

    private boolean matchesCampus(Kost k, String campus) {
        if ("ALL".equals(campus) || campus == null) return true;
        double targetLat = 0, targetLng = 0;
        String[] keywords;
        if ("UNRI".equals(campus)) {
            targetLat = LAT_UNRI; targetLng = LNG_UNRI;
            keywords = new String[]{"unri", "panam", "bangau sakti", "bina widya", "tampan", "subrantas", "soebrantas"};
        } else if ("UIR".equals(campus)) {
            targetLat = LAT_UIR; targetLng = LNG_UIR;
            keywords = new String[]{"uir", "marpoyan", "kaharuddin", "bukit raya", "pasir putih", "simpang tiga"};
        } else if ("UIN".equals(campus)) {
            targetLat = LAT_UIN; targetLng = LNG_UIN;
            keywords = new String[]{"uin", "suska", "simpang baru", "tuah karya", "garuda sakti"};
        } else if ("SUDIRMAN".equals(campus)) {
            targetLat = LAT_SUDIRMAN; targetLng = LNG_SUDIRMAN;
            keywords = new String[]{"sudirman", "sukajadi", "senapelan", "pekanbaru kota", "tuanku tambusai", "nangka"};
        } else {
            return true;
        }

        // Cek koordinat spasial jika tersedia
        if (k.hasCoordinates()) {
            double dist = GeoUtil.distanceKm(targetLat, targetLng, k.getLatitude(), k.getLongitude());
            if (dist <= CAMPUS_RADIUS_KM) return true;
        }

        // Cek fallback kata kunci di alamat, nama, atau deskripsi
        String haystack = (k.getNamaKost() + " " + k.getAlamat() + " " + k.getKelurahan() + " " + k.getKecamatan() + " " + k.getDeskripsi()).toLowerCase(java.util.Locale.ROOT);
        for (String kw : keywords) {
            if (haystack.contains(kw)) return true;
        }
        return false;
    }

    private void setChipStyle(TextView chip, boolean isActive) {
        if (!isAdded() || chip == null) return;
        if (isActive) {
            chip.setBackgroundResource(R.drawable.bg_badge_kategori_selected);
            chip.setTextColor(ContextCompat.getColor(requireContext(), R.color.white));
        } else {
            chip.setBackgroundResource(R.drawable.bg_badge_kategori_unselected);
            chip.setTextColor(ContextCompat.getColor(requireContext(), R.color.text_secondary));
        }
    }

    /**
     * Daftar utama: urut jarak terdekat bila lokasi pengguna diketahui,
     * selain itu urut dari yang terbaru. Judul section mengikuti urutan sebenarnya.
     */
    private void applyCategoryFilter() {
        List<Kost> filtered = new ArrayList<>();
        for (Kost k : masterKostList) {
            boolean catMatch = "SEMUA".equals(selectedCategory)
                    || (k.getTipeKost() != null && k.getTipeKost().name().equals(selectedCategory));
            boolean campusMatch = matchesCampus(k, selectedCampus);
            if (catMatch && campusMatch) {
                filtered.add(k);
            }
        }

        double lat = sessionManager.getUserSelectedLat();
        double lng = sessionManager.getUserSelectedLng();
        boolean hasLocation = lat != 0 && lng != 0;
        if (hasLocation) {
            Collections.sort(filtered, (a, b) -> {
                double da = a.hasCoordinates() ? GeoUtil.distanceKm(lat, lng, a.getLatitude(), a.getLongitude()) : Double.MAX_VALUE;
                double db = b.hasCoordinates() ? GeoUtil.distanceKm(lat, lng, b.getLatitude(), b.getLongitude()) : Double.MAX_VALUE;
                return Double.compare(da, db);
            });
            kostAdapter.setDistanceOrigin(lat, lng);
        } else {
            Collections.sort(filtered, (a, b) -> {
                if (b.getCreatedAt() != null && a.getCreatedAt() != null) {
                    return b.getCreatedAt().compareTo(a.getCreatedAt());
                }
                return 0;
            });
            kostAdapter.setDistanceOrigin(0, 0);
        }
        carouselAdapter.notifyDataSetChanged();
        sortedKostList = filtered;
        // Ganti kategori menghitung ulang urutan dan selalu mulai dari 10 teratas.
        renderVisibleSlice();
    }

    /**
     * Kirim 10 kost teratas ke adapter. Daftar lengkap tidak dimuat di beranda;
     * tombol "Lihat selengkapnya" membuka tab Cari.
     */
    private void renderVisibleSlice() {
        if (!isAdded() || kostAdapter == null) return;
        int end = Math.min(HOME_PREVIEW_LIMIT, sortedKostList.size());
        kostAdapter.submitList(new ArrayList<>(sortedKostList.subList(0, end)));
        updateSectionTitle(sessionManager.getUserSelectedLat() != 0 && sessionManager.getUserSelectedLng() != 0);
        updateSeeAllButton();
    }

    /**
     * Tombol footer hanya muncul jika masih ada kost di luar 10 teratas.
     * Menekannya membuka tab Cari dengan daftar lengkap.
     */
    private void updateSeeAllButton() {
        if (btnHomeSeeAll == null) return;
        btnHomeSeeAll.setVisibility(sortedKostList.size() > HOME_PREVIEW_LIMIT ? View.VISIBLE : View.GONE);
    }

    private void updateSectionTitle(boolean sortedByDistance) {
        if (tvSectionNewTitle == null) return;
        String loc = userLocationManager.getActiveLocationDisplay();
        boolean hasLabel = loc != null && !loc.trim().isEmpty() && !loc.equalsIgnoreCase("Pilih Lokasi");
        String base = sortedByDistance
                ? (hasLabel ? "Terdekat dari " + shortLocation(loc) : "Terdekat dari lokasimu")
                : "Rekomendasi kost pilihan";
        tvSectionNewTitle.setText(base);
    }

    private static String shortLocation(String display) {
        int comma = display.indexOf(',');
        return comma > 0 ? display.substring(0, comma).trim() : display.trim();
    }

    private void onErrorLoaded(String msg) {
        if (!isAdded()) return;
        showContent();
        if (masterKostList.isEmpty()) {
            showEmptyState(true, msg);
        } else {
            // Data lama tetap tampil; cukup beri tahu bahwa pembaruan gagal
            Toast.makeText(requireContext(), msg, Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public void onKostClick(Kost kost) {
        Intent intent = new Intent(requireContext(), DetailKostActivity.class);
        intent.putExtra("kost_id", kost.getIdKost());
        startActivity(intent);
    }

    @Override
    public void onFavoriteToggle(Kost kost, int position) {
        kostRepository.toggleFavorite(sessionManager.getUserUid(), kost, new DataCallback<Boolean>() {
            @Override
            public void onSuccess(Boolean isFavorite) {
                kost.setFavorite(isFavorite);
                kostAdapter.notifyItemChanged(position);
                carouselAdapter.notifyDataSetChanged();
                if (getContext() != null) {
                    Toast.makeText(getContext(), isFavorite ? "Ditambahkan ke Favorit" : "Dihapus dari Favorit", Toast.LENGTH_SHORT).show();
                }
            }

            @Override
            public void onError(String message) {
                if (getContext() != null) {
                    Toast.makeText(getContext(), message, Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    private void openSearchTab(String quickAction) {
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).navigateToSearch(quickAction, quickAction == null);
        }
    }

    private void openMapWithQuery(String query) {
        Intent intent = new Intent(requireContext(), MapSearchActivity.class);
        if (query != null && !query.isEmpty()) {
            intent.putExtra("search_query", query);
        }
        startActivity(intent);
    }

    private void showLocationPicker() {
        LocationPickerBottomSheet.show(
                requireContext(),
                (city, district, display) -> {
                    updateLocationUI();
                    updateDiscoveryArea(city);
                    applyCategoryFilter();
                },
                () -> {
                    if (locationPermissionLauncher != null) {
                        locationPermissionLauncher.launch(new String[]{
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                        });
                    }
                }
        );
    }

    private void detectDeviceLocation() {
        if (tvLocationLabel != null) {
            tvLocationLabel.setText("Mendeteksi lokasi…");
        }
        userLocationManager.detectCurrentLocation(new UserLocationManager.LocationCallback() {
            @Override
            public void onLocationDetected(String city, String district, double lat, double lng, String display) {
                if (!isAdded()) return;
                requireActivity().runOnUiThread(() -> {
                    updateLocationUI();
                    updateDiscoveryArea(city);
                    applyCategoryFilter();
                });
            }

            @Override
            public void onLocationFailed(String fallbackMessage) {
                if (!isAdded()) return;
                requireActivity().runOnUiThread(() -> updateLocationUI());
            }
        });
    }

    private void updateLocationUI() {
        if (!isAdded()) return;
        String loc = userLocationManager.getActiveLocationDisplay();
        boolean hasLabel = loc != null && !loc.trim().isEmpty() && !loc.equalsIgnoreCase("Pilih Lokasi");
        if (tvLocationLabel != null) tvLocationLabel.setText(hasLabel ? loc : "Pilih lokasi");
        if (tvSearchHint != null) {
            String city = userLocationManager.getActiveCity();
            tvSearchHint.setText(city != null && !city.isEmpty()
                    ? "Cari kost di " + city + "…"
                    : "Cari nama kost, jalan, kelurahan…");
        }
    }

    private void updateDiscoveryArea(String city) {
        if (!isAdded()) return;
        String activeCity = (city != null && !city.trim().isEmpty()) ? city.trim() : userLocationManager.getActiveCity();
        if (activeCity == null || activeCity.trim().isEmpty()) {
            activeCity = "Pekanbaru";
        }

        if (tvDiscoveryAreaTitle != null) {
            tvDiscoveryAreaTitle.setText("Jelajahi Area " + activeCity);
        }

        List<String> kecList = IndonesiaLocationData.getKecamatanList(activeCity);
        for (int i = 0; i < 4; i++) {
            if (kecList != null && kecList.size() > i) {
                areas[i] = kecList.get(i);
            } else {
                areas[i] = i == 0 ? activeCity : null;
            }
            View card = areaTitles[i] != null ? (View) areaTitles[i].getParent().getParent().getParent() : null;
            if (areas[i] == null) {
                if (card != null) card.setVisibility(View.GONE);
                continue;
            }
            if (card != null) card.setVisibility(View.VISIBLE);
            if (areaTitles[i] != null) areaTitles[i].setText(areas[i]);
            if (areaSubs[i] != null) areaSubs[i].setText(i == 0 && (kecList == null || kecList.isEmpty()) ? "Lihat di peta" : "Kecamatan • lihat peta");
        }
    }

    private void setupHomeStoriesSection(View root) {
        ivHomeStoryMyAvatar = root.findViewById(R.id.iv_home_story_my_avatar);
        tvHomeStoriesEmpty = root.findViewById(R.id.tv_home_stories_empty);
        rvHomeStories = root.findViewById(R.id.rv_home_stories);

        if (ivHomeStoryMyAvatar != null) {
            UserAvatarHelper.loadAvatar(ivHomeStoryMyAvatar, sessionManager.getUserAvatar());
        }

        View btnStoriesAll = root.findViewById(R.id.btn_home_stories_all);
        View btnFooterAll = root.findViewById(R.id.btn_home_stories_footer_all);
        View btnComposeBar = root.findViewById(R.id.btn_home_story_compose_bar);
        View btnOpenPhoto = root.findViewById(R.id.btn_home_story_open_full);

        View.OnClickListener openFull = v -> {
            if (!AuthPrompt.require(requireContext(), "Masuk untuk membaca dan berbagi cerita anak kost.")) return;
            startActivity(new Intent(requireContext(), StoryFeedActivity.class));
        };
        if (btnStoriesAll != null) btnStoriesAll.setOnClickListener(openFull);
        if (btnFooterAll != null) btnFooterAll.setOnClickListener(openFull);

        if (btnComposeBar != null) {
            btnComposeBar.setOnClickListener(v -> {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk membagikan cerita anak kost.")) return;
                StoryComposerBottomSheet.newInstance(false)
                        .show(getChildFragmentManager(), "home_story_composer");
            });
        }
        if (btnOpenPhoto != null) {
            btnOpenPhoto.setOnClickListener(v -> {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk membagikan cerita berfoto.")) return;
                StoryComposerBottomSheet.newInstance(true)
                        .show(getChildFragmentManager(), "home_story_composer_photo");
            });
        }

        getChildFragmentManager().setFragmentResultListener(
                StoryComposerBottomSheet.REQUEST_KEY,
                getViewLifecycleOwner(),
                (key, bundle) -> {
                    String raw = bundle.getString(StoryComposerBottomSheet.BUNDLE_STORY_JSON);
                    if (raw == null || raw.isEmpty() || homeStoryAdapter == null) return;
                    try {
                        JsonObject created = com.google.gson.JsonParser.parseString(raw).getAsJsonObject();
                        homeStoryAdapter.prependStory(created);
                        if (tvHomeStoriesEmpty != null) tvHomeStoriesEmpty.setVisibility(View.GONE);
                    } catch (Exception ignored) {}
                });

        getChildFragmentManager().setFragmentResultListener(
                StoryCommentsBottomSheet.REQUEST_KEY,
                getViewLifecycleOwner(),
                (key, bundle) -> {
                    long sid = bundle.getLong(StoryCommentsBottomSheet.BUNDLE_STORY_ID, -1L);
                    int cnt = bundle.getInt(StoryCommentsBottomSheet.BUNDLE_COMMENTS_COUNT, 0);
                    if (sid > 0 && homeStoryAdapter != null) {
                        homeStoryAdapter.updateCommentsCount(sid, cnt);
                    }
                });

        homeStoryAdapter = new StoryFeedAdapter(new StoryFeedAdapter.OnStoryActionListener() {
            @Override
            public void onLikeClick(JsonObject story, int position) {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk menyukai cerita.")) return;
                StoryFeedActivity.handleLikeToggle(requireContext(), story, position, homeStoryAdapter);
            }

            @Override
            public void onCommentClick(JsonObject story, int position) {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk berkomentar di cerita.")) return;
                long sid = story.has("id") ? story.get("id").getAsLong() : -1L;
                if (sid <= 0) return;
                String author = story.has("author_name") && !story.get("author_name").isJsonNull()
                        ? story.get("author_name").getAsString() : "";
                StoryCommentsBottomSheet.newInstance(sid, author)
                        .show(getChildFragmentManager(), "home_story_comments");
            }

            @Override
            public void onActionClick(JsonObject story, int position) {
                if (!AuthPrompt.require(requireContext(), "Masuk untuk melanjutkan.")) return;
                StoryFeedActivity.handleMoreAction(requireContext(), story, position, homeStoryAdapter);
            }
        });
        if (rvHomeStories != null) {
            rvHomeStories.setLayoutManager(new LinearLayoutManager(requireContext()));
            rvHomeStories.setNestedScrollingEnabled(false);
            rvHomeStories.setAdapter(homeStoryAdapter);
        }
    }

    private void loadHomeStories() {
        if (!isAdded() || homeStoryAdapter == null) return;
        if (ivHomeStoryMyAvatar != null) {
            UserAvatarHelper.loadAvatar(ivHomeStoryMyAvatar, sessionManager.getUserAvatar());
        }
        if (!sessionManager.isLoggedIn()) {
            homeStoryAdapter.submitList(new ArrayList<>());
            if (tvHomeStoriesEmpty != null) tvHomeStoriesEmpty.setVisibility(View.VISIBLE);
            return;
        }
        SupabaseClient.getInstance().createStoryService()
                .listStories(null, null, null, 1, 5)
                .enqueue(new Callback<JsonObject>() {
                    @Override
                    public void onResponse(Call<JsonObject> call, Response<JsonObject> response) {
                        if (!isAdded() || homeStoryAdapter == null) return;
                        if (!response.isSuccessful() || response.body() == null || !response.body().has("data")) {
                            if (tvHomeStoriesEmpty != null && homeStoryAdapter.getItemCount() == 0) {
                                tvHomeStoriesEmpty.setText("Belum ada cerita anak kost. Bagikan cerita pertamamu di atas!");
                                tvHomeStoriesEmpty.setVisibility(View.VISIBLE);
                            }
                            return;
                        }
                        JsonArray arr = response.body().getAsJsonArray("data");
                        List<JsonObject> list = new ArrayList<>();
                        for (JsonElement el : arr) {
                            if (el.isJsonObject()) list.add(el.getAsJsonObject());
                        }
                        homeStoryAdapter.submitList(list);
                        if (tvHomeStoriesEmpty != null) {
                            tvHomeStoriesEmpty.setText("Belum ada cerita anak kost. Bagikan cerita pertamamu di atas!");
                            tvHomeStoriesEmpty.setVisibility(list.isEmpty() ? View.VISIBLE : View.GONE);
                        }
                    }

                    @Override
                    public void onFailure(Call<JsonObject> call, Throwable t) {
                        if (isAdded() && tvHomeStoriesEmpty != null && homeStoryAdapter.getItemCount() == 0) {
                            tvHomeStoriesEmpty.setVisibility(View.VISIBLE);
                        }
                    }
                });
    }
}
