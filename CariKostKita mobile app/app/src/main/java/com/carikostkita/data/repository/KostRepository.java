package com.carikostkita.data.repository;



import android.content.Context;

import android.graphics.Bitmap;

import android.graphics.BitmapFactory;

import android.graphics.Matrix;

import android.media.ExifInterface;

import android.net.Uri;

import android.os.Handler;

import android.os.Looper;

import android.util.Log;

import com.carikostkita.data.model.Fasilitas;

import com.carikostkita.data.model.FotoKost;

import com.carikostkita.data.model.Kost;

import com.carikostkita.data.model.KostFilterCriteria;

import com.carikostkita.data.model.KostVerificationStatus;

import com.carikostkita.data.model.StatusKost;

import com.carikostkita.data.model.TipeKost;

import com.carikostkita.data.model.Wilayah;

import com.carikostkita.data.local.KostDiskCache;

import com.carikostkita.data.remote.SupabaseClient;

import com.carikostkita.data.remote.SupabaseDbService;

import com.carikostkita.data.remote.SupabaseStorageService;

import com.carikostkita.data.remote.FastApiKostService;

import com.carikostkita.data.remote.FastApiFavoriteService;

import com.carikostkita.data.remote.FastApiAdminKostService;

import com.carikostkita.data.remote.FastApiOwnerKostService;

import com.carikostkita.data.remote.FastApiOwnerStatsService;

import com.carikostkita.data.remote.dto.FavoriteDto;

import com.carikostkita.data.remote.dto.FavoriteListResponse;

import com.carikostkita.data.remote.dto.KostDto;

import com.carikostkita.data.remote.dto.KostListResponse;

import com.carikostkita.data.remote.dto.KostUpdateDto;

import com.carikostkita.data.remote.dto.StorageUploadResponse;

import com.carikostkita.util.ErrorMessages;

import com.carikostkita.util.SessionManager;

import com.google.gson.JsonArray;

import com.google.gson.JsonObject;

import java.io.ByteArrayOutputStream;

import java.io.File;

import java.io.FileInputStream;

import java.io.InputStream;

import java.util.ArrayList;

import java.util.HashMap;

import java.util.HashSet;

import java.util.List;

import java.util.Map;

import java.util.Set;

import java.util.UUID;

import java.util.concurrent.ExecutorService;

import java.util.concurrent.Executors;

import java.util.concurrent.TimeUnit;

import com.carikostkita.BuildConfig;

import okhttp3.MediaType;

import okhttp3.MultipartBody;

import okhttp3.OkHttpClient;

import okhttp3.Request;

import okhttp3.RequestBody;

import okhttp3.ResponseBody;

import retrofit2.Response;



public class KostRepository {

    private static final String TAG = "KostRepository";

    private static final String BUCKET = "kost-images";

    private static final int MAX_PHOTO_EDGE_PX = 1600;

    private static final int PHOTO_JPEG_QUALITY = 82;



    private final Context appContext;

    private final SupabaseDbService dbService;

    private final FastApiKostService kostService;

    private final FastApiFavoriteService favoriteService;

    private final FastApiOwnerStatsService ownerStatsService;

    private final FastApiOwnerKostService ownerKostService;

    private final FastApiAdminKostService adminKostService;

    private final ActivityLogRepository activityLogRepository;

    private final SupabaseStorageService storageService;

    private final SessionManager sessionManager;

    private final ExecutorService executor;

    private final Handler mainHandler;



    public static class AdminStats {

        public int totalKost;

        public int totalTersedia;

        public int totalPenuh;

        public int totalPending;

        public int totalFasilitas;

        public int kostAktif;

        public int kostTerverifikasi;

        public List<KostDto> kostList = new ArrayList<>();



        public AdminStats(int totalKost, int totalTersedia, int totalPenuh, int totalPending, int totalFasilitas) {

            this.totalKost = totalKost;

            this.totalTersedia = totalTersedia;

            this.totalPenuh = totalPenuh;

            this.totalPending = totalPending;

            this.totalFasilitas = totalFasilitas;

            this.kostAktif = totalTersedia;

            this.kostTerverifikasi = totalTersedia + totalPenuh;

        }

    }



    public static class PemilikStats {

        public int totalKost;

        public int totalAktif;

        public int totalPending;

        public int totalRevisi;

        public int totalTersedia;

        public int totalTerisi;

        public int totalFavorit = 0;

        /** Jumlah kost yang belum mengisi data kamar (tidak ikut dihitung di okupansi). */

        public int kostTanpaDataKamar = 0;

        public final List<KostDto> kostList = new ArrayList<>();



        public PemilikStats(int totalKost, int totalAktif, int totalPending, int totalRevisi, int totalTersedia, int totalTerisi) {

            this.totalKost = totalKost;

            this.totalAktif = totalAktif;

            this.totalPending = totalPending;

            this.totalRevisi = totalRevisi;

            this.totalTersedia = totalTersedia;

            this.totalTerisi = totalTerisi;

        }

    }



    /** Hasil simpan/ubah kost, termasuk jumlah foto yang gagal diunggah. */

    public static class SaveResult {

        public final String kostId;

        public final int failedUploads;

        public final boolean sentToReview;



        public SaveResult(String kostId, int failedUploads, boolean sentToReview) {

            this.kostId = kostId;

            this.failedUploads = failedUploads;

            this.sentToReview = sentToReview;

        }

    }



    public KostRepository(Context context) {

        this.appContext = context != null ? context.getApplicationContext() : null;

        this.dbService = SupabaseClient.getInstance().createService(SupabaseDbService.class);

        this.kostService = SupabaseClient.getInstance().createKostService();

        this.favoriteService = SupabaseClient.getInstance().createFavoriteService();

        this.ownerStatsService = SupabaseClient.getInstance().createOwnerStatsService();

        this.ownerKostService = SupabaseClient.getInstance().createOwnerKostService();

        this.adminKostService = SupabaseClient.getInstance().createAdminKostService();

        this.activityLogRepository = new ActivityLogRepository(context);

        this.storageService = SupabaseClient.getInstance().createService(SupabaseStorageService.class);

        this.sessionManager = new SessionManager(context);

        this.executor = Executors.newFixedThreadPool(4);

        this.mainHandler = new Handler(Looper.getMainLooper());

    }



    // =========================================================================

    // PUBLIC CATALOG & USER QUERIES

    // =========================================================================



    private Map<String, String> publicCatalogFilters() {

        Map<String, String> filters = new HashMap<>();

        filters.put("verification_status", "eq." + KostVerificationStatus.APPROVED.name());

        filters.put("status", "neq." + StatusKost.TIDAK_AKTIF.name());

        return filters;

    }



    /** Hapus karakter yang punya arti khusus di filter PostgREST agar query tidak rusak. */

    static String sanitizeKeyword(String keyword) {

        if (keyword == null) return "";

        return keyword.replaceAll("[^\\p{L}\\p{N}\\s\\-']", " ").replaceAll("\\s+", " ").trim();

    }





    /**
     * Ambil seluruh halaman katalog dari FastAPI.
     *
     * Endpoint publik membatasi satu halaman maksimal 100 baris dan hanya
     * mengembalikan penunjuk {@code has_more}. Tanpa berjalan naik halaman,
     * aplikasi hanya menampilkan 50 listing pertama sementara dashboard admin
     * menampilkan seluruh katalog.
     */
    private List<com.carikostkita.data.remote.dto.KostDto> fetchAllKostPages(
            String query,
            String province,
            String city,
            String district,
            String type,
            Double minPrice,
            Double maxPrice,
            String facilities,
            Boolean onlyAvailable,
            String sort,
            int pageSize) throws java.io.IOException {

        java.util.List<com.carikostkita.data.remote.dto.KostDto> all = new java.util.ArrayList<>();
        int page = 1;
        final int maxPages = 20; // izinkan loop sampai seluruh katalog selesai (hingga 20 halaman)

        while (page <= maxPages) {
            Response<com.carikostkita.data.remote.dto.KostListResponse> res =
                    kostService.listPublicKosts(
                            query, province, city, district, type, minPrice, maxPrice,
                            facilities, onlyAvailable, sort, page, pageSize).execute();

            if (!res.isSuccessful() || res.body() == null) {
                if (page == 1) {
                    throw new java.io.IOException("Gagal memuat katalog kost dari FastAPI (HTTP "
                            + (res.isSuccessful() ? "kosong" : res.code()) + ").");
                }
                // Halaman berikutnya gagal: gunakan data yang sudah terkumpul.
                break;
            }

            java.util.List<com.carikostkita.data.remote.dto.KostDto> data = res.body().data;
            if (data != null) all.addAll(data);

            com.carikostkita.data.remote.dto.KostListResponse.Pagination pagination = res.body().pagination;
            if (pagination == null || !pagination.hasMore || data == null || data.isEmpty()) break;
            page++;
        }

        return all;
    }

    public void getAllActiveKost(String currentUserId, DataCallback<List<Kost>> callback) {

        executor.execute(() -> {

            try {

                try {

                    // Batch pertama kecil (24 item) agar skeleton langsung selesai cepat,
                    // lalu muat sisa katalog penuh di background tanpa menahan UI.
                    Response<com.carikostkita.data.remote.dto.KostListResponse> fastRes =
                            kostService.listPublicKosts(
                                    null, null, null, null, null, null, null, null, null, "TERBARU", 1, 24).execute();

                    if (fastRes.isSuccessful() && fastRes.body() != null && fastRes.body().data != null && !fastRes.body().data.isEmpty()) {
                        List<Kost> firstBatch = mapDtoListToKost(new ArrayList<>(fastRes.body().data));
                        populateFavorites(firstBatch, currentUserId);
                        mainHandler.post(() -> callback.onSuccess(firstBatch));
                    }

                    List<com.carikostkita.data.remote.dto.KostDto> allDtos = new ArrayList<>();
                    int page = 1;
                    int pageSize = 250;
                    boolean hasMore = true;

                    while (hasMore && page <= 12) {
                        Response<com.carikostkita.data.remote.dto.KostListResponse> pageRes =
                                kostService.listPublicKosts(
                                        null, null, null, null, null, null, null, null, null, "TERBARU", page, pageSize).execute();

                        if (!pageRes.isSuccessful() || pageRes.body() == null || pageRes.body().data == null || pageRes.body().data.isEmpty()) {
                            break;
                        }

                        allDtos.addAll(pageRes.body().data);
                        com.carikostkita.data.remote.dto.KostListResponse.Pagination pagination = pageRes.body().pagination;
                        hasMore = pagination != null && pagination.hasMore;
                        page++;
                    }

                    if (!allDtos.isEmpty()) {
                        List<Kost> fullList = mapDtoListToKost(allDtos);
                        populateFavorites(fullList, currentUserId);
                        if (appContext != null) {
                            KostDiskCache.save(appContext, fullList);
                        }
                        mainHandler.post(() -> callback.onSuccess(fullList));
                        return;
                    }
                    mainHandler.post(() -> callback.onSuccess(new ArrayList<>()));
                    return;

                } catch (Exception apiEx) {

                    Log.w(TAG, "FastAPI listPublicKosts error: " + apiEx.getMessage());

                    postError(callback, ErrorMessages.fromException("getAllActiveKost", apiEx));

                    return;

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getAllActiveKost", e));

            }

        });

    }



    public void getAllActiveKost(int legacyUserId, DataCallback<List<Kost>> callback) {

        getAllActiveKost(sessionManager.getUserUid(), callback);

    }



    public void searchKost(String keyword, String currentUserId, DataCallback<List<Kost>> callback) {

        KostFilterCriteria criteria = new KostFilterCriteria();

        criteria.setKeyword(keyword);

        filterKost(criteria, currentUserId, callback);

    }



    public void searchKost(String keyword, int legacyUserId, DataCallback<List<Kost>> callback) {

        searchKost(keyword, sessionManager.getUserUid(), callback);

    }



    public void filterKost(KostFilterCriteria criteria, String currentUserId, DataCallback<List<Kost>> callback) {

        executor.execute(() -> {

            try {

                // 1. Coba kueri filter komprehensif melalui FastAPI

                try {

                    String queryParam = criteria != null ? sanitizeKeyword(criteria.getKeyword()) : null;

                    if (queryParam != null && queryParam.isEmpty()) queryParam = null;



                    String kecamatanParam = criteria != null && criteria.getKecamatan() != null && !criteria.getKecamatan().trim().isEmpty()

                            ? criteria.getKecamatan().trim() : null;



                    String tipeKostParam = criteria != null && criteria.getTipeKost() != null

                            ? criteria.getTipeKost().name() : null;



                    Double hargaMinParam = criteria != null && criteria.getMinHarga() != null && criteria.getMinHarga() > 0

                            ? criteria.getMinHarga() : null;



                    Double hargaMaxParam = criteria != null && criteria.getMaxHarga() != null && criteria.getMaxHarga() > 0

                            ? criteria.getMaxHarga() : null;



                    Boolean hanyaTersediaParam = criteria != null && criteria.getStatus() == StatusKost.TERSEDIA

                            ? true : null;



                    String sortParam = criteria != null && criteria.getSortBy() != null

                            ? criteria.getSortBy() : "TERBARU";



                    String fasilitasParam = null;

                    if (criteria != null && criteria.getFasilitasIds() != null && !criteria.getFasilitasIds().isEmpty()) {

                        List<String> names = new ArrayList<>();

                        for (Integer fid : criteria.getFasilitasIds()) {

                            String fname = Fasilitas.nameForId(fid);

                            if (fname != null && !fname.isEmpty()) {

                                names.add(fname);

                            }

                        }

                        if (!names.isEmpty()) {

                            fasilitasParam = android.text.TextUtils.join(",", names);

                        }

                    }



                    List<com.carikostkita.data.remote.dto.KostDto> kostDtos = fetchAllKostPages(

                            queryParam,

                            null,

                            null,

                            kecamatanParam,

                            tipeKostParam,

                            hargaMinParam,

                            hargaMaxParam,

                            fasilitasParam,

                            hanyaTersediaParam,

                            sortParam,

                            100);



                    if (kostDtos != null) {

                        List<Kost> list = mapDtoListToKost(kostDtos);

                        list = applyDistance(list, criteria);

                        populateFavorites(list, currentUserId);

                        final List<Kost> resultList = list;

                        mainHandler.post(() -> callback.onSuccess(resultList));

                        return;

                    }

                } catch (Exception apiEx) {

                    Log.w(TAG, "FastAPI filterKost error: " + apiEx.getMessage());

                    postError(callback, ErrorMessages.fromException("filterKost", apiEx));

                    return;

                }



                // 2. Fallback aman ke PostgREST jika FastAPI mengalami kendala jaringan

                Map<String, String> filters = publicCatalogFilters();

                List<String> andConditions = new ArrayList<>();



                if (criteria != null) {

                    if (criteria.getTipeKost() != null) {

                        filters.put("gender_type", "eq." + criteria.getTipeKost().name());

                    }

                    if (criteria.getMinHarga() != null && criteria.getMinHarga() > 0) {

                        andConditions.add("price_min.gte." + criteria.getMinHarga().longValue());

                    }

                    if (criteria.getMaxHarga() != null && criteria.getMaxHarga() > 0) {

                        andConditions.add("price_min.lte." + criteria.getMaxHarga().longValue());

                    }

                    if (criteria.getStatus() == StatusKost.TERSEDIA) {

                        filters.put("status", "eq." + StatusKost.TERSEDIA.name());

                        andConditions.add("or(kamar_tersedia.is.null,kamar_tersedia.gt.0)");

                    }

                    if (criteria.getKecamatan() != null && !criteria.getKecamatan().trim().isEmpty()) {

                        filters.put("district", "ilike." + sanitizeKeyword(criteria.getKecamatan()));

                    }

                    String clean = sanitizeKeyword(criteria.getKeyword());

                    if (!clean.isEmpty()) {

                        filters.put("or", "(name.ilike.*" + clean + "*,nama_kost.ilike.*" + clean

                                + "*,address.ilike.*" + clean + "*,district.ilike.*" + clean

                                + "*,village.ilike.*" + clean + "*,city.ilike.*" + clean + "*)");

                    }

                }

                if (!andConditions.isEmpty()) {

                    filters.put("and", "(" + android.text.TextUtils.join(",", andConditions) + ")");

                }



                String order = "created_at.desc";

                if (criteria != null && "TERMURAH".equalsIgnoreCase(criteria.getSortBy())) {

                    order = "price_min.asc,created_at.desc";

                } else if (criteria != null && "TERMAHAL".equalsIgnoreCase(criteria.getSortBy())) {

                    order = "price_min.desc,created_at.desc";

                }



                Response<List<KostDto>> res = dbService.getKosts(filters, "*", order).execute();

                if (res.isSuccessful() && res.body() != null) {

                    List<Kost> list = mapDtoListToKost(res.body());



                    if (criteria != null && criteria.getFasilitasIds() != null && !criteria.getFasilitasIds().isEmpty()) {

                        List<Kost> filtered = new ArrayList<>();

                        for (Kost k : list) {

                            if (matchFasilitas(k, criteria.getFasilitasIds())) {

                                filtered.add(k);

                            }

                        }

                        list = filtered;

                    }



                    list = applyDistance(list, criteria);

                    populateFavorites(list, currentUserId);

                    final List<Kost> resultList = list;

                    mainHandler.post(() -> callback.onSuccess(resultList));

                } else {

                    postError(callback, ErrorMessages.fromResponse("filterKost", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("filterKost", e));

            }

        });

    }



    public void filterKost(KostFilterCriteria criteria, int legacyUserId, DataCallback<List<Kost>> callback) {

        filterKost(criteria, sessionManager.getUserUid(), callback);

    }



    /** Filter radius & urutan "Terdekat" dihitung di perangkat dari lokasi yang dipilih pengguna. */

    private List<Kost> applyDistance(List<Kost> list, KostFilterCriteria criteria) {

        if (criteria == null) return list;

        boolean byDistance = "TERDEKAT".equalsIgnoreCase(criteria.getSortBy());

        Double radius = criteria.getMaxDistanceKm();

        if (!byDistance && (radius == null || radius <= 0)) return list;

        double lat = criteria.getOriginLat() != null ? criteria.getOriginLat() : sessionManager.getUserSelectedLat();

        double lng = criteria.getOriginLng() != null ? criteria.getOriginLng() : sessionManager.getUserSelectedLng();

        if (lat == 0 || lng == 0) return list;

        List<Kost> result = new ArrayList<>();

        for (Kost k : list) {

            if (radius != null && radius > 0) {

                if (!k.hasCoordinates()) continue;

                if (com.carikostkita.util.GeoUtil.distanceKm(lat, lng, k.getLatitude(), k.getLongitude()) > radius) continue;

            }

            result.add(k);

        }

        if (byDistance) {

            java.util.Collections.sort(result, (a, b) -> Double.compare(

                    a.hasCoordinates() ? com.carikostkita.util.GeoUtil.distanceKm(lat, lng, a.getLatitude(), a.getLongitude()) : Double.MAX_VALUE,

                    b.hasCoordinates() ? com.carikostkita.util.GeoUtil.distanceKm(lat, lng, b.getLatitude(), b.getLongitude()) : Double.MAX_VALUE));

        }

        return result;

    }



    /** Cocokkan berdasarkan nama fasilitas master yang tersimpan di kolom kosts.fasilitas. */

    private boolean matchFasilitas(Kost kost, List<Integer> reqIds) {

        Set<String> existing = new HashSet<>();

        for (String name : kost.getFasilitas()) {

            if (name != null) existing.add(name.trim().toLowerCase());

        }

        for (Integer req : reqIds) {

            String name = Fasilitas.nameForId(req);

            if (name == null || !existing.contains(name.toLowerCase())) return false;

        }

        return true;

    }



    public void getKostDetail(String idKost, String currentUserId, DataCallback<Kost> callback) {

        executor.execute(() -> {

            try {

                try {

                    Response<com.carikostkita.data.remote.dto.KostDetailResponse> apiRes =

                            kostService.readPublicKost(idKost).execute();

                    if (apiRes.isSuccessful() && apiRes.body() != null && apiRes.body().data != null) {

                        Kost kost = mapDtoToKost(apiRes.body().data);

                        if (kost.getHarga() > 0) {

                            if (currentUserId != null && currentUserId.equals(sessionManager.getUserUid())) {

                                kost.setFavorite(sessionManager.isFavorite(idKost));
                                try {
                                    String token = activeAccessToken();
                                    if (token != null) {
                                        Response<com.carikostkita.data.remote.dto.FavoriteResponse> favRes =
                                                favoriteService.readFavorite("Bearer " + token, idKost).execute();
                                        if (favRes.isSuccessful() && favRes.body() != null && favRes.body().data != null) {
                                            kost.setFavorite(true);
                                            sessionManager.setFavorite(idKost, true);
                                        }
                                    }
                                } catch (Exception ignored) {}

                            }

                            mainHandler.post(() -> callback.onSuccess(kost));

                            return;

                        }

                        Log.w(TAG, "FastAPI readPublicKost returned zero-price item, falling back to PostgREST");

                    }

                } catch (Exception apiEx) {

                    Log.w(TAG, "FastAPI readPublicKost fallback to PostgREST: " + apiEx.getMessage());

                }



                Response<List<KostDto>> res = dbService.getKostById("eq." + idKost, "*").execute();

                if (res.isSuccessful() && res.body() != null && !res.body().isEmpty()) {

                    Kost kost = mapDtoToKost(res.body().get(0));

                    kost.setFavorite(sessionManager.isFavorite(idKost));
                    if (currentUserId != null && currentUserId.equals(sessionManager.getUserUid())) {
                        try {
                            String token = activeAccessToken();
                            if (token != null) {
                                Response<com.carikostkita.data.remote.dto.FavoriteResponse> favRes =
                                        favoriteService.readFavorite("Bearer " + token, idKost).execute();
                                if (favRes.isSuccessful() && favRes.body() != null && favRes.body().data != null) {
                                    kost.setFavorite(true);
                                    sessionManager.setFavorite(idKost, true);
                                }
                            }
                        } catch (Exception ignored) {}
                    }

                    mainHandler.post(() -> callback.onSuccess(kost));

                } else if (res.isSuccessful()) {

                    postError(callback, "Kost ini sudah tidak tersedia atau telah dihapus pemiliknya.");

                } else {

                    postError(callback, ErrorMessages.fromResponse("getKostDetail", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getKostDetail", e));

            }

        });

    }



    public void getKostDetail(int legacyId, int legacyUserId, DataCallback<Kost> callback) {

        getKostDetail(String.valueOf(legacyId), sessionManager.getUserUid(), callback);

    }



    // =========================================================================

    // FAVORITES

    // =========================================================================



    public void toggleFavorite(String userId, Kost kost, DataCallback<Boolean> callback) {
        if (kost == null) {
            postError(callback, "Data kost tidak valid.");
            return;
        }
        String idKost = kost.getIdKost();
        executor.execute(() -> {
            try {
                boolean isGuest = (userId == null || userId.isEmpty() || !sessionManager.isLoggedIn());
                if (!isGuest && !userId.equals(sessionManager.getUserUid())) {
                    postError(callback, ErrorMessages.FORBIDDEN);
                    return;
                }

                boolean currentFav = sessionManager.isFavorite(idKost);
                boolean targetFav = !currentFav;

                // 1. Simpan seketika di penyimpanan persisten FavoriteDiskCache
                if (targetFav) {
                    kost.setFavorite(true);
                    if (appContext != null) {
                        com.carikostkita.data.local.FavoriteDiskCache.addFavorite(appContext, kost);
                    }
                    sessionManager.setFavorite(idKost, true);
                } else {
                    kost.setFavorite(false);
                    if (appContext != null) {
                        com.carikostkita.data.local.FavoriteDiskCache.removeFavorite(appContext, idKost);
                    }
                    sessionManager.setFavorite(idKost, false);
                }

                // 2. Sinkronkan ke server jika sudah login (best-effort)
                if (!isGuest) {
                    String token = activeAccessToken();
                    if (token != null) {
                        String bearer = "Bearer " + token;
                        try {
                            if (targetFav) {
                                favoriteService.addFavorite(bearer, idKost).execute();
                            } else {
                                favoriteService.removeFavorite(bearer, idKost).execute();
                            }
                        } catch (Exception syncEx) {
                            Log.w(TAG, "Sync favorite to server failed (saved locally): " + syncEx.getMessage());
                        }
                    }
                }

                mainHandler.post(() -> callback.onSuccess(targetFav));
            } catch (Exception e) {
                postError(callback, ErrorMessages.fromException("toggleFavorite", e));
            }
        });
    }

    public void toggleFavorite(String userId, String idKost, DataCallback<Boolean> callback) {
        Kost resolved = null;
        if (appContext != null && idKost != null) {
            for (Kost k : com.carikostkita.data.local.FavoriteDiskCache.loadFavorites(appContext)) {
                if (k != null && idKost.equals(k.getIdKost())) {
                    resolved = k;
                    break;
                }
            }
            if (resolved == null) {
                for (Kost k : com.carikostkita.data.local.KostDiskCache.load(appContext)) {
                    if (k != null && idKost.equals(k.getIdKost())) {
                        resolved = k;
                        break;
                    }
                }
            }
        }
        if (resolved != null) {
            toggleFavorite(userId, resolved, callback);
            return;
        }

        executor.execute(() -> {
            try {
                boolean isGuest = (userId == null || userId.isEmpty() || !sessionManager.isLoggedIn());
                if (!isGuest && !userId.equals(sessionManager.getUserUid())) {
                    postError(callback, ErrorMessages.FORBIDDEN);
                    return;
                }

                boolean currentFav = sessionManager.isFavorite(idKost);
                boolean targetFav = !currentFav;

                sessionManager.setFavorite(idKost, targetFav);
                if (!targetFav && appContext != null) {
                    com.carikostkita.data.local.FavoriteDiskCache.removeFavorite(appContext, idKost);
                }

                if (!isGuest) {
                    String token = activeAccessToken();
                    if (token != null) {
                        String bearer = "Bearer " + token;
                        try {
                            if (targetFav) {
                                favoriteService.addFavorite(bearer, idKost).execute();
                            } else {
                                favoriteService.removeFavorite(bearer, idKost).execute();
                            }
                        } catch (Exception syncEx) {
                            Log.w(TAG, "Sync favorite to server failed (saved locally): " + syncEx.getMessage());
                        }
                    }
                }

                mainHandler.post(() -> callback.onSuccess(targetFav));
            } catch (Exception e) {
                postError(callback, ErrorMessages.fromException("toggleFavorite", e));
            }
        });
    }

    public void toggleFavorite(int legacyUserId, int legacyKostId, DataCallback<Boolean> callback) {
        toggleFavorite(sessionManager.getUserUid(), String.valueOf(legacyKostId), callback);
    }

    public void toggleFavorite(int legacyUserId, String idKost, DataCallback<Boolean> callback) {
        toggleFavorite(sessionManager.getUserUid(), idKost, callback);
    }

    public void getFavorites(String userId, DataCallback<List<Kost>> callback) {
        executor.execute(() -> {
            try {
                List<Kost> list = new ArrayList<>();
                Set<String> seenKostIds = new HashSet<>();

                // 1. Muat data seketika dari FavoriteDiskCache (persisten offline-first)
                if (appContext != null) {
                    List<Kost> localList = com.carikostkita.data.local.FavoriteDiskCache.loadFavorites(appContext);
                    for (Kost k : localList) {
                        if (k != null && k.getIdKost() != null && !seenKostIds.contains(k.getIdKost())) {
                            k.setFavorite(true);
                            seenKostIds.add(k.getIdKost());
                            list.add(k);
                        }
                    }
                }

                // 2. Jika ada token aktif, sinkronkan dengan server di background
                String token = activeAccessToken();
                if (token != null) {
                    try {
                        Response<FavoriteListResponse> favRes = favoriteService
                                .listFavorites("Bearer " + token).execute();
                        if (favRes.isSuccessful() && favRes.body() != null && favRes.body().data != null) {
                            List<String> serverFavIds = new ArrayList<>();
                            for (FavoriteDto f : favRes.body().data) {
                                if (f == null) continue;
                                String kid = f.kostId != null ? f.kostId : f.id;
                                if (kid != null) serverFavIds.add(kid);

                                if (f.kost != null) {
                                    Kost k = mapDtoToKost(f.kost);
                                    k.setFavorite(true);
                                    if (k.getVerificationStatus() != KostVerificationStatus.APPROVED) {
                                        k.setStatus(StatusKost.TIDAK_AKTIF);
                                    }
                                    if (k.getId() != null && !seenKostIds.contains(k.getId())) {
                                        seenKostIds.add(k.getId());
                                        list.add(k);
                                    }
                                } else if (f.namaKost != null && !f.namaKost.isEmpty()) {
                                    Kost k = new Kost();
                                    k.setId(kid);
                                    k.setNamaKost(f.namaKost);
                                    k.setAlamat(f.alamat != null ? f.alamat : "");
                                    k.setHarga(f.harga != null ? f.harga : 0);
                                    k.setPriceMin(f.harga != null ? f.harga : 0);
                                    k.setPriceMax(f.harga != null ? f.harga : 0);
                                    k.setTipeKost(TipeKost.fromString(f.tipeKost));
                                    k.setStatus(StatusKost.fromString(f.status));
                                    k.setVerificationStatus(KostVerificationStatus.fromString(f.verificationStatus));
                                    k.setFavorite(true);
                                    if (f.thumbnailUrl != null) {
                                        k.setThumbnailUrl(f.thumbnailUrl);
                                        List<String> imgs = new ArrayList<>();
                                        imgs.add(f.thumbnailUrl);
                                        k.setImageUrls(imgs);
                                    }
                                    if (k.getId() != null && !seenKostIds.contains(k.getId())) {
                                        seenKostIds.add(k.getId());
                                        list.add(k);
                                    }
                                }
                            }
                            sessionManager.addFavoriteIds(serverFavIds);
                        }
                    } catch (Exception apiEx) {
                        Log.w(TAG, "Fetch server favorites failed: " + apiEx.getMessage());
                    }
                }

                // 3. Ambil detail kost untuk ID yang tersimpan tapi belum ada di list
                Set<String> allFavIds = new HashSet<>(sessionManager.getFavoriteIds());
                allFavIds.removeAll(seenKostIds);

                for (String kid : allFavIds) {
                    if (kid == null || kid.isEmpty()) continue;
                    Kost resolvedKost = null;
                    if (appContext != null) {
                        for (Kost k : com.carikostkita.data.local.KostDiskCache.load(appContext)) {
                            if (k != null && kid.equals(k.getIdKost())) {
                                resolvedKost = k;
                                break;
                            }
                        }
                    }
                    if (resolvedKost == null) {
                        try {
                            Response<com.carikostkita.data.remote.dto.KostDetailResponse> detailRes =
                                    kostService.readPublicKost(kid).execute();
                            if (detailRes.isSuccessful() && detailRes.body() != null && detailRes.body().data != null) {
                                resolvedKost = mapDtoToKost(detailRes.body().data);
                            }
                        } catch (Exception ignored) {}
                    }
                    if (resolvedKost == null) {
                        try {
                            Response<List<com.carikostkita.data.remote.dto.KostDto>> dbRes =
                                    dbService.getKostById("eq." + kid, "*").execute();
                            if (dbRes.isSuccessful() && dbRes.body() != null && !dbRes.body().isEmpty()) {
                                resolvedKost = mapDtoToKost(dbRes.body().get(0));
                            }
                        } catch (Exception ignored) {}
                    }

                    if (resolvedKost != null) {
                        resolvedKost.setFavorite(true);
                        if (resolvedKost.getVerificationStatus() != KostVerificationStatus.APPROVED) {
                            resolvedKost.setStatus(StatusKost.TIDAK_AKTIF);
                        }
                        if (!seenKostIds.contains(resolvedKost.getIdKost())) {
                            seenKostIds.add(resolvedKost.getIdKost());
                            list.add(resolvedKost);
                        }
                    }
                }

                // Perbarui FavoriteDiskCache dengan list terbaru
                if (appContext != null && !list.isEmpty()) {
                    com.carikostkita.data.local.FavoriteDiskCache.saveFavorites(appContext, list);
                }

                mainHandler.post(() -> callback.onSuccess(list));
            } catch (Exception e) {
                postError(callback, ErrorMessages.fromException("getFavorites", e));
            }
        });
    }

    public void getFavorites(int legacyUserId, DataCallback<List<Kost>> callback) {
        getFavorites(sessionManager.getUserUid(), callback);
    }

    private void populateFavorites(List<Kost> list, String currentUserId) {
        if (list == null || list.isEmpty()) return;
        try {
            Set<String> localFavs = appContext != null
                    ? com.carikostkita.data.local.FavoriteDiskCache.getFavoriteIds(appContext)
                    : sessionManager.getFavoriteIds();
            for (Kost k : list) {
                if (k.getId() != null && localFavs.contains(k.getId())) {
                    k.setFavorite(true);
                }
            }

            if (currentUserId == null || !currentUserId.equals(sessionManager.getUserUid())) return;

            String token = activeAccessToken();
            if (token == null) return;

            Response<FavoriteListResponse> favRes = favoriteService
                    .listFavorites("Bearer " + token).execute();
            if (favRes.isSuccessful() && favRes.body() != null && favRes.body().data != null) {
                Set<String> favSet = new HashSet<>();
                for (FavoriteDto f : favRes.body().data) {
                    String kid = f.kostId != null ? f.kostId : f.id;
                    if (kid != null) favSet.add(kid);
                }
                sessionManager.addFavoriteIds(favSet);
                Set<String> merged = sessionManager.getFavoriteIds();
                for (Kost k : list) {
                    if (k.getId() != null) {
                        k.setFavorite(merged.contains(k.getId()));
                    }
                }
            }
        } catch (Exception ignored) {}
    }



    private String activeAccessToken() {

        String token = sessionManager.getAccessToken();

        if (token == null || token.isEmpty()) return null;

        if (sessionManager.isTokenExpired()) {

            return SupabaseClient.getInstance().refreshTokenBlocking(token);

        }

        return token;

    }



    // =========================================================================

    // PEMILIK & ADMIN OPERATIONS

    // =========================================================================



    private List<KostDto> fetchAllOwnerKostDtos() throws java.io.IOException {
        List<KostDto> all = new ArrayList<>();
        int page = 1;
        while (page <= 20) {
            Response<KostListResponse> res = ownerKostService.listMyOwnerKostsTyped(page, 100).execute();
            if (!res.isSuccessful() || res.body() == null) {
                if (page == 1) {
                    throw new java.io.IOException("Gagal memuat daftar kost pemilik (HTTP " + res.code() + ").");
                }
                break;
            }
            if (res.body().data != null) all.addAll(res.body().data);
            KostListResponse.Pagination p = res.body().pagination;
            if (p == null || !p.hasMore || res.body().data == null || res.body().data.isEmpty()) break;
            page++;
        }
        return all;
    }

    private List<KostDto> fetchAllAdminKostDtos() throws java.io.IOException {
        List<KostDto> all = new ArrayList<>();
        int page = 1;
        while (page <= 30) {
            Response<KostListResponse> res = adminKostService.listAdminKosts(page, 100).execute();
            if (!res.isSuccessful() || res.body() == null) {
                if (page == 1) {
                    throw new java.io.IOException("Gagal memuat daftar kost admin (HTTP " + res.code() + ").");
                }
                break;
            }
            if (res.body().data != null) all.addAll(res.body().data);
            KostListResponse.Pagination p = res.body().pagination;
            if (p == null || !p.hasMore || res.body().data == null || res.body().data.isEmpty()) break;
            page++;
        }
        return all;
    }

    public void getAllKostForAdmin(DataCallback<List<Kost>> callback) {

        executor.execute(() -> {

            try {

                List<KostDto> dtos = fetchAllAdminKostDtos();

                List<Kost> list = mapDtoListToKost(dtos);

                mainHandler.post(() -> callback.onSuccess(list));

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getAllKostForAdmin", e));

            }

        });

    }



    public void getKostByPemilik(String ownerId, DataCallback<List<Kost>> callback) {

        executor.execute(() -> {

            try {

                List<KostDto> dtos = fetchAllOwnerKostDtos();

                List<Kost> list = mapDtoListToKost(dtos);

                mainHandler.post(() -> callback.onSuccess(list));

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getKostByPemilik", e));

            }

        });

    }



    public void getKostByPemilik(int legacyId, DataCallback<List<Kost>> callback) {

        getKostByPemilik(sessionManager.getUserUid(), callback);

    }



    public void saveKostWithFotos(Kost kost, List<Integer> fasilitasIds, List<FotoKost> fotos, DataCallback<SaveResult> callback) {

        executor.execute(() -> {

            try {

                if (kost.getOwnerId() == null || kost.getOwnerId().isEmpty()) {

                    kost.setOwnerId(sessionManager.getUserUid());

                }



                UploadResult upload = uploadFotos(fotos);

                if (fotos != null && !fotos.isEmpty() && upload.urls.isEmpty()) {

                    postError(callback, "Semua foto gagal diunggah. Periksa koneksi lalu coba lagi.");

                    return;

                }

                applyUploadedFotos(kost, fotos, upload);

                applyFasilitas(kost, fasilitasIds);



                JsonObject payload = buildOwnerKostPayload(kost, false);

                Response<JsonObject> res = ownerKostService.createMyOwnerKost(payload).execute();

                if (res.isSuccessful() && res.body() != null && res.body().has("data") && res.body().get("data").isJsonObject()) {

                    JsonObject created = res.body().getAsJsonObject("data");

                    String createdId = created.has("id") && !created.get("id").isJsonNull() ? created.get("id").getAsString() : "";

                    String verStatus = created.has("verification_status") && !created.get("verification_status").isJsonNull()

                            ? created.get("verification_status").getAsString() : "PENDING";

                    boolean review = !KostVerificationStatus.APPROVED.name().equalsIgnoreCase(verStatus);

                    SaveResult result = new SaveResult(createdId, upload.failed, review);

                    mainHandler.post(() -> callback.onSuccess(result));

                } else {

                    postError(callback, ErrorMessages.fromResponse("insertKost", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("saveKost", e));

            }

        });

    }



    public void updateKostWithFotos(Kost kost, List<Integer> fasilitasIds, List<FotoKost> fotos, DataCallback<SaveResult> callback) {

        executor.execute(() -> {

            try {

                UploadResult upload = uploadFotos(fotos);

                if (fotos != null && !fotos.isEmpty() && upload.urls.isEmpty()) {

                    postError(callback, "Semua foto gagal diunggah. Periksa koneksi lalu coba lagi.");

                    return;

                }

                applyUploadedFotos(kost, fotos, upload);

                applyFasilitas(kost, fasilitasIds);



                JsonObject payload = buildOwnerKostPayload(kost, true);

                Response<JsonObject> res = ownerKostService.updateMyOwnerKost(String.valueOf(kost.getId()), payload).execute();

                if (res.isSuccessful() && res.body() != null && res.body().has("data") && res.body().get("data").isJsonObject()) {

                    JsonObject updated = res.body().getAsJsonObject("data");

                    String verStatus = updated.has("verification_status") && !updated.get("verification_status").isJsonNull()

                            ? updated.get("verification_status").getAsString() : "PENDING";

                    boolean review = !KostVerificationStatus.APPROVED.name().equalsIgnoreCase(verStatus);

                    SaveResult result = new SaveResult(kost.getId(), upload.failed, review);

                    mainHandler.post(() -> callback.onSuccess(result));

                } else if (res.isSuccessful()) {

                    postError(callback, ErrorMessages.FORBIDDEN);

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateKost", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateKost", e));

            }

        });

    }

    private JsonObject buildOwnerKostPayload(Kost kost, boolean isUpdate) {
        JsonObject obj = new JsonObject();
        obj.addProperty("name", kost.getNamaKost() != null ? kost.getNamaKost() : "");
        obj.addProperty("address", kost.getAlamat() != null ? kost.getAlamat() : "");
        obj.addProperty("description", kost.getDeskripsi() != null ? kost.getDeskripsi() : "");
        if (kost.getNoWhatsapp() != null && !kost.getNoWhatsapp().trim().isEmpty()) {
            obj.addProperty("no_whatsapp", kost.getNoWhatsapp().trim());
        }
        obj.addProperty("gender_type", kost.getTipeKost() != null ? kost.getTipeKost().name() : "CAMPUR");
        obj.addProperty("price_min", Math.max(0.0, kost.getHarga()));
        double pMax = kost.getPriceMax() >= kost.getHarga() ? kost.getPriceMax() : kost.getHarga();
        obj.addProperty("price_max", Math.max(0.0, pMax));
        obj.addProperty("total_kamar", Math.max(1, kost.getTotalKamar()));
        if (kost.hasRoomInfo()) {
            obj.addProperty("kamar_tersedia", Math.max(0, kost.getKamarTersedia()));
        }
        JsonArray facArr = new JsonArray();
        if (kost.getFasilitas() != null) {
            for (String f : kost.getFasilitas()) {
                if (f != null && !f.trim().isEmpty()) facArr.add(f.trim());
            }
        }
        obj.add("facilities", facArr);
        JsonArray imgArr = new JsonArray();
        if (kost.getImageUrls() != null) {
            for (String url : kost.getImageUrls()) {
                if (url != null && !url.trim().isEmpty()) imgArr.add(url.trim());
            }
        }
        obj.add("image_urls", imgArr);
        if (kost.getThumbnailUrl() != null && !kost.getThumbnailUrl().trim().isEmpty()) {
            obj.addProperty("thumbnail_url", kost.getThumbnailUrl().trim());
        }
        if (kost.getProvinsi() != null && !kost.getProvinsi().trim().isEmpty()) obj.addProperty("province", kost.getProvinsi().trim());
        if (kost.getKota() != null && !kost.getKota().trim().isEmpty()) obj.addProperty("city", kost.getKota().trim());
        if (kost.getKecamatan() != null && !kost.getKecamatan().trim().isEmpty()) obj.addProperty("district", kost.getKecamatan().trim());
        if (kost.getKelurahan() != null && !kost.getKelurahan().trim().isEmpty()) obj.addProperty("village", kost.getKelurahan().trim());
        if (kost.getLatitude() != 0 || kost.getLongitude() != 0) {
            obj.addProperty("latitude", kost.getLatitude());
            obj.addProperty("longitude", kost.getLongitude());
        }
        if (isUpdate) {
            obj.addProperty("status", kost.getStatus() != null ? kost.getStatus().name() : "TERSEDIA");
            obj.addProperty("submit_for_verification", kost.getVerificationStatus() == KostVerificationStatus.PENDING);
        } else {
            obj.addProperty("save_as_draft", kost.getStatus() == StatusKost.TIDAK_AKTIF);
        }
        return obj;
    }

    public void deleteKost(String idKost, DataCallback<Boolean> callback) {
        executor.execute(() -> {
            try {
                Response<JsonObject> res = ownerKostService.deleteMyOwnerKost(idKost).execute();
                if (res.isSuccessful()) {
                    mainHandler.post(() -> callback.onSuccess(true));
                } else {
                    postError(callback, ErrorMessages.fromResponse("deleteKost", res));
                }
            } catch (Exception e) {
                postError(callback, ErrorMessages.fromException("deleteKost", e));
            }
        });
    }

    public void deleteKost(int idKost, DataCallback<Boolean> callback) {
        deleteKost(String.valueOf(idKost), callback);
    }

    private void applyFasilitas(Kost kost, List<Integer> fasilitasIds) {

        if (fasilitasIds == null) return;

        List<String> names = new ArrayList<>();

        for (int id : fasilitasIds) {

            String name = Fasilitas.nameForId(id);

            if (name != null) names.add(name);

        }

        kost.setFasilitas(names);

    }



    private void applyUploadedFotos(Kost kost, List<FotoKost> fotos, UploadResult upload) {

        if (upload.urls.isEmpty()) return;

        kost.setImageUrls(new ArrayList<>(upload.urls));

        String thumb = upload.urls.get(0);

        if (fotos != null) {

            for (int i = 0; i < fotos.size(); i++) {

                String url = upload.urlByIndex.get(i);

                if (url != null && fotos.get(i).isThumbnail()) {

                    thumb = url;

                    break;

                }

            }

        }

        kost.setThumbnailUrl(thumb);

    }



    private static class UploadResult {

        final List<String> urls = new ArrayList<>();

        final Map<Integer, String> urlByIndex = new HashMap<>();

        int failed = 0;

    }



    /**

     * Unggah foto baru (URI lokal) dan pertahankan foto lama (URL http).

     * Foto dikecilkan ke sisi terpanjang {@link #MAX_PHOTO_EDGE_PX} dan disimpan di

     * folder milik user agar sesuai kebijakan storage per pengguna.

     */

    private UploadResult uploadFotos(List<FotoKost> fotos) {

        UploadResult result = new UploadResult();

        if (fotos == null || fotos.isEmpty()) return result;



        String folder = sessionManager.getUserUid();

        if (folder == null || folder.isEmpty()) folder = "anon";



        for (int i = 0; i < fotos.size(); i++) {

            String path = fotos.get(i).getPathFile();

            if (path == null || path.trim().isEmpty()) continue;



            if (path.startsWith("http://") || path.startsWith("https://")) {

                result.urls.add(path);

                result.urlByIndex.put(i, path);

                continue;

            }



            try {

                byte[] bytes = readCompressedJpeg(path);

                if (bytes == null) {

                    result.failed++;

                    continue;

                }

                String filename = "kost_" + System.currentTimeMillis() + "_" + i + ".jpg";

                RequestBody fileBody = RequestBody.create(bytes, MediaType.parse("image/jpeg"));

                RequestBody requestBody = new MultipartBody.Builder()
                        .setType(MultipartBody.FORM)
                        .addFormDataPart("file", filename, fileBody)
                        .build();

                String uploadUrl = BuildConfig.API_BASE_URL.replaceAll("/+$", "") + "/api/v1/upload-image";

                Request request = new Request.Builder()
                        .url(uploadUrl)
                        .post(requestBody)
                        .build();

                OkHttpClient client = new OkHttpClient.Builder()
                        .connectTimeout(30, TimeUnit.SECONDS)
                        .readTimeout(60, TimeUnit.SECONDS)
                        .writeTimeout(60, TimeUnit.SECONDS)
                        .build();

                try (okhttp3.Response response = client.newCall(request).execute()) {
                    if (response.isSuccessful() && response.body() != null) {
                        String respStr = response.body().string();
                        JsonObject json = new com.google.gson.Gson().fromJson(respStr, JsonObject.class);
                        if (json != null && json.has("url")) {
                            String url = json.get("url").getAsString();
                            result.urls.add(url);
                            result.urlByIndex.put(i, url);
                            continue;
                        }
                    }
                    Log.w(TAG, "uploadFoto server error HTTP " + response.code());
                    result.failed++;
                }

            } catch (Exception e) {

                Log.e(TAG, "uploadFoto exception: " + e.getMessage());

                result.failed++;

            }

        }

        return result;

    }



    /** Baca foto dari URI/file, perbaiki rotasi EXIF, perkecil, lalu kompres ke JPEG. */

    private byte[] readCompressedJpeg(String path) {

        if (appContext == null) return null;

        try {

            BitmapFactory.Options bounds = new BitmapFactory.Options();

            bounds.inJustDecodeBounds = true;

            try (InputStream is = openStream(path)) {

                if (is == null) return null;

                BitmapFactory.decodeStream(is, null, bounds);

            }

            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null;



            int sample = 1;

            int longest = Math.max(bounds.outWidth, bounds.outHeight);

            while (longest / (sample * 2) >= MAX_PHOTO_EDGE_PX) sample *= 2;



            BitmapFactory.Options opts = new BitmapFactory.Options();

            opts.inSampleSize = sample;

            Bitmap bitmap;

            try (InputStream is = openStream(path)) {

                bitmap = BitmapFactory.decodeStream(is, null, opts);

            }

            if (bitmap == null) return null;



            int rotation = 0;

            try (InputStream is = openStream(path)) {

                if (is != null) {

                    int orientation = new ExifInterface(is).getAttributeInt(

                            ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);

                    if (orientation == ExifInterface.ORIENTATION_ROTATE_90) rotation = 90;

                    else if (orientation == ExifInterface.ORIENTATION_ROTATE_180) rotation = 180;

                    else if (orientation == ExifInterface.ORIENTATION_ROTATE_270) rotation = 270;

                }

            } catch (Exception ignored) {}



            float scale = Math.min(1f, (float) MAX_PHOTO_EDGE_PX / Math.max(bitmap.getWidth(), bitmap.getHeight()));

            if (scale < 1f || rotation != 0) {

                Matrix m = new Matrix();

                m.postScale(scale, scale);

                m.postRotate(rotation);

                Bitmap transformed = Bitmap.createBitmap(bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), m, true);

                if (transformed != bitmap) bitmap.recycle();

                bitmap = transformed;

            }



            ByteArrayOutputStream out = new ByteArrayOutputStream();

            bitmap.compress(Bitmap.CompressFormat.JPEG, PHOTO_JPEG_QUALITY, out);

            bitmap.recycle();

            return out.toByteArray();

        } catch (OutOfMemoryError | Exception e) {

            Log.e(TAG, "Gagal memproses foto: " + path, e);

            return null;

        }

    }



    private InputStream openStream(String path) throws Exception {

        if (path.startsWith("content://")) {

            return appContext.getContentResolver().openInputStream(Uri.parse(path));

        }

        String filePath = path.startsWith("file://") ? Uri.parse(path).getPath() : path;

        File file = new File(filePath);

        return file.exists() ? new FileInputStream(file) : null;

    }



    public void updateStatus(String idKost, StatusKost status, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                JsonObject body = new JsonObject();

                body.addProperty("status", status.name());

                String token = sessionManager.getAccessToken();

                Response<JsonObject> res = ownerKostService.updateMyKostStatus("Bearer " + token, idKost, body).execute();

                if (res.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateStatus", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateStatus", e));

            }

        });

    }



    /** Update only this owner's listing availability; other roles keep their separate admin path. */

    public void updateOwnerStatus(String idKost, StatusKost status, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                if (status != StatusKost.TERSEDIA && status != StatusKost.PENUH) {

                    postError(callback, "Status ketersediaan tidak valid.");

                    return;

                }

                String token = sessionManager.getAccessToken();

                if (token == null || token.isEmpty()) {

                    postError(callback, ErrorMessages.SESSION_EXPIRED);

                    return;

                }

                JsonObject body = new JsonObject();

                body.addProperty("status", status.name());

                Response<JsonObject> api = ownerKostService

                        .updateMyKostStatus("Bearer " + token, idKost, body).execute();

                if (api.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                    return;

                }

                if (api.code() != 404) {

                    postError(callback, ErrorMessages.fromResponse("updateOwnerStatus", api));

                    return;

                }



                // Compatibility only for an older FastAPI deployment without the owner route.

                KostUpdateDto dto = new KostUpdateDto();

                dto.status = status.name();

                Response<List<KostDto>> legacy = dbService.updateKost("eq." + idKost, dto).execute();

                if (legacy.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateOwnerStatus", legacy));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateOwnerStatus", e));

            }

        });

    }



    /** Update a listing's availability for the authenticated admin/developer only. */

    public void updateAdminStatus(String idKost, StatusKost status, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                if (status != StatusKost.TERSEDIA && status != StatusKost.PENUH) {

                    postError(callback, "Status ketersediaan tidak valid.");

                    return;

                }

                String token = sessionManager.getAccessToken();

                if (token == null || token.isEmpty()) {

                    postError(callback, ErrorMessages.SESSION_EXPIRED);

                    return;

                }

                JsonObject body = new JsonObject();

                body.addProperty("status", status.name());

                Response<JsonObject> api = adminKostService

                        .updateKostStatus("Bearer " + token, idKost, body).execute();

                if (api.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                    return;

                }

                if (api.code() != 404) {

                    postError(callback, ErrorMessages.fromResponse("updateAdminStatus", api));

                    return;

                }



                // Compatibility for an API deployment that predates this route.

                KostUpdateDto dto = new KostUpdateDto();

                dto.status = status.name();

                Response<List<KostDto>> legacy = dbService.updateKost("eq." + idKost, dto).execute();

                if (legacy.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateAdminStatus", legacy));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateAdminStatus", e));

            }

        });

    }



    /**

     * Ubah jumlah kamar kosong (dan status Tersedia/Penuh) tanpa memicu review ulang:

     * trigger server hanya me-review ulang perubahan isi listing.

     */

    public void updateRoomAvailability(String idKost, int kamarTersedia, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                JsonObject body = new JsonObject();

                body.addProperty("kamar_tersedia", Math.max(0, kamarTersedia));

                body.addProperty("status", kamarTersedia > 0 ? StatusKost.TERSEDIA.name() : StatusKost.PENUH.name());

                Response<JsonObject> res = ownerKostService.updateMyOwnerKost(idKost, body).execute();

                if (res.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateRoomAvailability", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateRoomAvailability", e));

            }

        });

    }



    /** Ajukan ulang kost REJECTED/REVISION_REQUIRED melalui API pemilik. */

    public void resubmit(String idKost, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                String token = sessionManager.getAccessToken();

                if (token == null || token.isEmpty()) {

                    postError(callback, ErrorMessages.SESSION_EXPIRED);

                    return;

                }



                Response<JsonObject> api = ownerKostService

                        .resubmitMyKost("Bearer " + token, idKost).execute();

                if (api.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                    return;

                }

                if (api.code() != 404) {

                    postError(callback, ErrorMessages.fromResponse("resubmit", api));

                    return;

                }



                // Compatibility for API deployments that predate this route.

                Map<String, Object> p = new HashMap<>();

                p.put("target_id", idKost);

                Response<ResponseBody> res = dbService.rpc("resubmit_kost", p).execute();

                if (res.isSuccessful()) {

                    mainHandler.post(() -> callback.onSuccess(true));

                } else {

                    postError(callback, ErrorMessages.fromResponse("resubmit", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("resubmit", e));

            }

        });

    }



    public void updateStatus(int legacyId, StatusKost status, DataCallback<Boolean> callback) {

        updateStatus(String.valueOf(legacyId), status, callback);

    }



    public void getPendingKosts(DataCallback<List<Kost>> callback) {

        executor.execute(() -> {

            try {

                Map<String, String> filters = new HashMap<>();

                filters.put("verification_status", "in.(" + KostVerificationStatus.PENDING.name() + "," + KostVerificationStatus.REVISION_REQUIRED.name() + ")");



                Response<List<KostDto>> res = dbService.getKosts(filters, "*", "created_at.desc").execute();

                if (res.isSuccessful() && res.body() != null) {

                    List<Kost> list = mapDtoListToKost(res.body());

                    mainHandler.post(() -> callback.onSuccess(list));

                } else {

                    postError(callback, ErrorMessages.fromResponse("getPendingKosts", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getPendingKosts", e));

            }

        });

    }



    public void updateKostVerification(String idKost, KostVerificationStatus status, String catatanRevisi,

                                      String adminId, String adminName, DataCallback<Boolean> callback) {

        executor.execute(() -> {

            try {

                KostUpdateDto dto = new KostUpdateDto();

                dto.verificationStatus = status.name();

                dto.catatanRevisi = catatanRevisi != null ? catatanRevisi : "";



                Response<List<KostDto>> res = dbService.updateKost("eq." + idKost, dto).execute();

                if (res.isSuccessful() && res.body() != null && !res.body().isEmpty()) {

                    activityLogRepository.logActivity(

                            sessionManager.getUserUid(), adminName != null ? adminName : "Developer",

                            "VERIFIKASI_KOST",

                            "Kost \"" + res.body().get(0).namaKost + "\" diubah menjadi " + status.getDisplayName()

                                    + (catatanRevisi != null && !catatanRevisi.isEmpty() ? " (" + catatanRevisi + ")" : ""),

                            "KOST", idKost);



                    mainHandler.post(() -> callback.onSuccess(true));

                } else if (res.isSuccessful()) {

                    postError(callback, ErrorMessages.FORBIDDEN);

                } else {

                    postError(callback, ErrorMessages.fromResponse("updateKostVerification", res));

                }

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("updateKostVerification", e));

            }

        });

    }



    public void updateVerificationStatus(String idKost, KostVerificationStatus status, String catatanRevisi, DataCallback<Boolean> callback) {

        updateKostVerification(idKost, status, catatanRevisi, sessionManager.getUserUid(), sessionManager.getUserName(), callback);

    }



    public void updateVerificationStatus(int legacyId, KostVerificationStatus status, String catatanRevisi, DataCallback<Boolean> callback) {

        updateVerificationStatus(String.valueOf(legacyId), status, catatanRevisi, callback);

    }



    public void getAdminStats(DataCallback<AdminStats> callback) {

        executor.execute(() -> {

            try {

                List<KostDto> dtos = fetchAllAdminKostDtos();

                int total = dtos.size();

                int tersedia = 0;

                int penuh = 0;

                int pending = 0;

                int approved = 0;

                for (KostDto k : dtos) {

                    if ("TERSEDIA".equalsIgnoreCase(k.status)) tersedia++;

                    if ("PENUH".equalsIgnoreCase(k.status)) penuh++;

                    if ("PENDING".equalsIgnoreCase(k.verificationStatus) || "REVISION_REQUIRED".equalsIgnoreCase(k.verificationStatus)) pending++;

                    if ("APPROVED".equalsIgnoreCase(k.verificationStatus)) approved++;

                }

                AdminStats stats = new AdminStats(total, tersedia, penuh, pending, Fasilitas.getMaster().size());

                stats.kostList.addAll(dtos);

                stats.kostAktif = tersedia;

                stats.kostTerverifikasi = approved;

                mainHandler.post(() -> callback.onSuccess(stats));

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getAdminStats", e));

            }

        });

    }



    public void getPemilikStats(String ownerId, DataCallback<PemilikStats> callback) {

        executor.execute(() -> {

            try {

                List<KostDto> dtos = fetchAllOwnerKostDtos();

                int total = dtos.size();

                int aktif = 0;

                int pending = 0;

                int revisi = 0;

                int tersedia = 0;

                int terisi = 0;

                int tanpaData = 0;

                for (KostDto k : dtos) {

                    if ("APPROVED".equalsIgnoreCase(k.verificationStatus)) {

                        if (!"TIDAK_AKTIF".equalsIgnoreCase(k.status)) aktif++;

                    } else if ("PENDING".equalsIgnoreCase(k.verificationStatus)) {

                        pending++;

                    } else if ("REVISION_REQUIRED".equalsIgnoreCase(k.verificationStatus)) {

                        revisi++;

                    }

                    if (k.totalKamar != null && k.kamarTersedia != null && k.totalKamar > 0) {

                        tersedia += k.kamarTersedia;

                        terisi += Math.max(0, k.totalKamar - k.kamarTersedia);

                    } else {

                        tanpaData++;

                    }

                }

                PemilikStats stats = new PemilikStats(total, aktif, pending, revisi, tersedia, terisi);

                stats.kostTanpaDataKamar = tanpaData;

                stats.kostList.addAll(dtos);

                stats.totalFavorit = fetchOwnerFavoriteCount();

                mainHandler.post(() -> callback.onSuccess(stats));

            } catch (Exception e) {

                postError(callback, ErrorMessages.fromException("getPemilikStats", e));

            }

        });

    }



    /**

     * Jumlah pencari yang memfavoritkan kost milik pemilik ini. Tabel favorites hanya bisa

     * dibaca pemiliknya sendiri, jadi angka ini diambil lewat fungsi SQL owner_favorite_count.

     */

    private int fetchOwnerFavoriteCount() {

        try {

            String token = sessionManager.getAccessToken();

            if (token == null || token.isEmpty()) return 0;



            Response<JsonObject> api = ownerStatsService.getMyFavoriteCount("Bearer " + token).execute();

            if (api.isSuccessful() && api.body() != null

                    && api.body().has("data") && api.body().getAsJsonObject("data").has("favorite_count")) {

                return Math.max(0, api.body().getAsJsonObject("data").get("favorite_count").getAsInt());

            }

            if (api.code() != 404) {

                Log.w(TAG, "FastAPI gagal membaca statistik favorit (HTTP " + api.code() + ")");

                return 0;

            }



            // Older API deployments may not have this route yet; the migration

            // also repairs the legacy RPC to use the bigint identity bridge.

            Response<ResponseBody> legacy = dbService.rpc("owner_favorite_count", new HashMap<>()).execute();

            if (legacy.isSuccessful() && legacy.body() != null) {

                String raw = legacy.body().string().trim();

                return Integer.parseInt(raw.replaceAll("[^0-9]", "").isEmpty() ? "0" : raw.replaceAll("[^0-9]", ""));

            }

        } catch (Exception e) {

            Log.w(TAG, "owner_favorite_count belum tersedia: " + e.getMessage());

        }

        return 0;

    }



    public void getPemilikStats(int legacyId, DataCallback<PemilikStats> callback) {

        getPemilikStats(sessionManager.getUserUid(), callback);

    }



    // =========================================================================

    // MASTER DATA (FASILITAS & WILAYAH)

    // =========================================================================



    public void getAllFasilitas(DataCallback<List<Fasilitas>> callback) {

        mainHandler.post(() -> callback.onSuccess(getMasterFasilitas()));

    }



    public void getAllWilayah(DataCallback<List<Wilayah>> callback) {

        mainHandler.post(() -> callback.onSuccess(getMasterWilayah()));

    }



    public static List<Fasilitas> getMasterFasilitas() {

        return Fasilitas.getMaster();

    }



    public static List<Wilayah> getMasterWilayah() {

        List<Wilayah> list = new ArrayList<>();

        list.add(new Wilayah(1, "Bukit Raya", "Simpang Tiga", "Pekanbaru"));

        return list;

    }



    // =========================================================================

    // MAPPERS

    // =========================================================================



    private List<Kost> mapDtoListToKost(List<KostDto> dtos) {

        List<Kost> list = new ArrayList<>();

        if (dtos != null) {

            for (KostDto d : dtos) {

                list.add(mapDtoToKost(d));

            }

        }

        return list;

    }



    private Kost mapDtoToKost(KostDto dto) {

        Kost k = new Kost();

        k.setId(dto.id);

        k.setOwnerId(dto.ownerId);

        k.setNamaKost(dto.namaKost);

        k.setAlamat(dto.alamat);

        k.setPatokan(dto.patokan);

        k.setHarga(dto.harga != null ? dto.harga : 0);

        k.setPriceMin(dto.harga != null ? dto.harga : 0);

        k.setPriceMax(dto.priceMax != null && dto.priceMax > 0 ? dto.priceMax : (dto.harga != null ? dto.harga : 0));

        k.setTipeKost(TipeKost.fromString(dto.tipeKost));

        k.setDeskripsi(dto.deskripsi);

        k.setNoWhatsapp(dto.noWhatsapp);

        k.setLatitude(dto.latitude != null ? dto.latitude : 0);

        k.setLongitude(dto.longitude != null ? dto.longitude : 0);

        k.setStatus(StatusKost.fromString(dto.status));

        k.setVerificationStatus(KostVerificationStatus.fromString(dto.verificationStatus));

        k.setCatatanRevisi(dto.catatanRevisi);

        k.setProvinsi(dto.provinsi);

        k.setKota(dto.kota);

        k.setKecamatan(dto.kecamatan);

        k.setKelurahan(dto.kelurahan);

        k.setUkuranKamar(dto.ukuranKamar);

        // Jangan mengarang jumlah kamar: null berarti pemilik belum mengisi

        k.setTotalKamar(dto.totalKamar != null ? dto.totalKamar : 0);

        k.setKamarTersedia(dto.kamarTersedia != null ? dto.kamarTersedia : Kost.ROOMS_UNKNOWN);

        // Normalisasi foto: dukung URL web, Base64 Data URI (Excel import), dan path relatif server
        String validThumb = com.carikostkita.util.ImageLoaderUtil.normalizeUrl(dto.thumbnailUrl);
        List<String> validImages = new ArrayList<>();
        if (dto.imageUrls != null) {
            for (String img : dto.imageUrls) {
                String norm = com.carikostkita.util.ImageLoaderUtil.normalizeUrl(img);
                if (norm != null && !norm.isEmpty()) {
                    validImages.add(norm);
                }
            }
        }
        if (validThumb == null && !validImages.isEmpty()) {
            validThumb = validImages.get(0);
        }
        k.setThumbnailUrl(validThumb);
        k.setImageUrls(validImages);

        k.setFasilitas(dto.fasilitas);

        k.setDeposit(dto.deposit);

        k.setMinimalSewaBulan(dto.minimalSewaBulan);

        k.setBiayaTambahan(dto.biayaTambahan);

        k.setAturan(dto.aturan);

        k.setRatingAvg(dto.ratingAvg != null ? dto.ratingAvg : 0);

        k.setRatingCount(dto.ratingCount != null ? dto.ratingCount : 0);

        k.setCreatedAt(dto.createdAt);

        k.setUpdatedAt(dto.updatedAt);

        return k;

    }



    private KostDto mapKostToDto(Kost kost) {

        KostDto dto = new KostDto();

        dto.ownerId = kost.getOwnerId();

        dto.namaKost = kost.getNamaKost();

        dto.alamat = kost.getAlamat();

        dto.patokan = kost.getPatokan();

        dto.harga = kost.getHarga();

        dto.priceMax = kost.getPriceMax();

        dto.tipeKost = kost.getTipeKost() != null ? kost.getTipeKost().name() : "CAMPUR";

        dto.deskripsi = kost.getDeskripsi();

        dto.noWhatsapp = kost.getNoWhatsapp();

        dto.latitude = kost.getLatitude();

        dto.longitude = kost.getLongitude();

        dto.status = kost.getStatus() != null ? kost.getStatus().name() : "TERSEDIA";

        // Status verifikasi final ditentukan trigger di server; nilai ini hanya permintaan

        dto.verificationStatus = kost.getVerificationStatus() != null ? kost.getVerificationStatus().name() : "PENDING";

        dto.catatanRevisi = kost.getCatatanRevisi();

        dto.provinsi = kost.getProvinsi();

        dto.kota = kost.getKota();

        dto.kecamatan = kost.getKecamatan();

        dto.kelurahan = kost.getKelurahan();

        dto.ukuranKamar = kost.getUkuranKamar();

        dto.totalKamar = kost.getTotalKamar();

        dto.kamarTersedia = kost.hasRoomInfo() ? kost.getKamarTersedia() : null;

        dto.thumbnailUrl = kost.getThumbnailUrl();

        dto.imageUrls = kost.getImageUrls();

        dto.fasilitas = kost.getFasilitas();

        dto.deposit = kost.getDeposit();

        dto.minimalSewaBulan = kost.getMinimalSewaBulan();

        dto.biayaTambahan = kost.getBiayaTambahan();

        dto.aturan = kost.getAturan().isEmpty() ? null : kost.getAturan();

        return dto;

    }



    private KostUpdateDto mapKostToUpdateDto(Kost kost) {

        KostUpdateDto dto = new KostUpdateDto();

        dto.namaKost = kost.getNamaKost();

        dto.alamat = kost.getAlamat();

        dto.patokan = kost.getPatokan();

        dto.harga = kost.getHarga();

        dto.priceMax = kost.getPriceMax();

        dto.tipeKost = kost.getTipeKost() != null ? kost.getTipeKost().name() : "CAMPUR";

        dto.deskripsi = kost.getDeskripsi();

        dto.noWhatsapp = kost.getNoWhatsapp();

        dto.latitude = kost.getLatitude();

        dto.longitude = kost.getLongitude();

        dto.status = kost.getStatus() != null ? kost.getStatus().name() : "TERSEDIA";

        dto.verificationStatus = kost.getVerificationStatus() != null ? kost.getVerificationStatus().name() : "PENDING";

        dto.catatanRevisi = kost.getCatatanRevisi();

        dto.provinsi = kost.getProvinsi();

        dto.kota = kost.getKota();

        dto.kecamatan = kost.getKecamatan();

        dto.kelurahan = kost.getKelurahan();

        dto.ukuranKamar = kost.getUkuranKamar();

        dto.totalKamar = kost.getTotalKamar();

        dto.kamarTersedia = kost.hasRoomInfo() ? kost.getKamarTersedia() : null;

        dto.thumbnailUrl = kost.getThumbnailUrl();

        dto.imageUrls = kost.getImageUrls();

        dto.fasilitas = kost.getFasilitas();

        dto.deposit = kost.getDeposit();

        dto.minimalSewaBulan = kost.getMinimalSewaBulan();

        dto.biayaTambahan = kost.getBiayaTambahan();

        dto.aturan = kost.getAturan(); // daftar kosong = hapus semua aturan

        return dto;

    }



    private <T> void postError(DataCallback<T> callback, String msg) {

        mainHandler.post(() -> callback.onError(msg));

    }

}

