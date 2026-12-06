package com.carikostkita.util;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;
import com.carikostkita.data.model.Role;
import com.carikostkita.data.model.User;
import com.carikostkita.data.model.VerificationStatus;
import com.carikostkita.data.remote.SupabaseClient;
import java.util.Map;

public class SessionManager {
    private static final String PREF_NAME = "carikostkita_session";
    private static final String ENCRYPTED_PREF_NAME = "carikostkita_session_enc";
    private static final String KEY_IS_LOGGED_IN = "is_logged_in";
    private static final String KEY_USER_UID = "user_uid";
    private static final String KEY_ACCESS_TOKEN = "access_token";
    private static final String KEY_REFRESH_TOKEN = "refresh_token";
    private static final String KEY_TOKEN_EXPIRES_AT = "token_expires_at";
    private static final String KEY_USER_NAME = "user_name";
    private static final String KEY_USER_EMAIL = "user_email";
    private static final String KEY_USER_ROLE = "user_role";
    private static final String KEY_USER_PHONE = "user_phone";
    private static final String KEY_USER_AVATAR = "user_avatar";
    private static final String KEY_USER_BIO = "user_bio";
    private static final String KEY_VERIFICATION_STATUS = "verification_status";
    private static final String KEY_CATATAN_REVISI = "catatan_revisi";
    private static final String KEY_AUTH_PROVIDER = "auth_provider";
    private static final String KEY_IS_FIRST_TIME_LAUNCH = "is_first_time_launch";
    public static final String KEY_ONBOARDING_COMPLETED = "onboarding_completed";
    private static final String KEY_ACTIVE_ROLE_MODE = "active_role_mode";

    private final SharedPreferences pref;
    private final SharedPreferences.Editor editor;
    private final Context context;

    public SessionManager(Context context) {
        this.context = context.getApplicationContext();
        this.pref = createEncryptedPreferences(this.context);
        this.editor = pref.edit();

        // Restore Supabase token to client if active
        String token = getAccessToken();
        if (token != null && !token.isEmpty()) {
            SupabaseClient.getInstance().setAccessToken(token);
        }
    }

    private static SharedPreferences createEncryptedPreferences(Context appCtx) {
        try {
            MasterKey masterKey = new MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build();
            SharedPreferences enc = EncryptedSharedPreferences.create(
                    appCtx,
                    ENCRYPTED_PREF_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            );
            // Migrate legacy unencrypted session once if present
            SharedPreferences legacy = appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            Map<String, ?> legacyAll = legacy.getAll();
            if (!legacyAll.isEmpty() && enc.getAll().isEmpty()) {
                SharedPreferences.Editor encEdit = enc.edit();
                for (Map.Entry<String, ?> entry : legacyAll.entrySet()) {
                    Object v = entry.getValue();
                    if (v instanceof String) encEdit.putString(entry.getKey(), (String) v);
                    else if (v instanceof Boolean) encEdit.putBoolean(entry.getKey(), (Boolean) v);
                    else if (v instanceof Long) encEdit.putLong(entry.getKey(), (Long) v);
                    else if (v instanceof Integer) encEdit.putInt(entry.getKey(), (Integer) v);
                    else if (v instanceof Float) encEdit.putFloat(entry.getKey(), (Float) v);
                }
                encEdit.apply();
                legacy.edit().clear().apply();
            }
            return enc;
        } catch (Exception e) {
            android.util.Log.w("SessionManager", "EncryptedSharedPreferences fallback: " + e.getMessage());
            return appCtx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        }
    }

    public void createLoginSession(User user) {
        createLoginSession(user, null, null, 0);
    }

    public void createLoginSession(User user, String accessToken, String refreshToken, long expiresInSeconds) {
        editor.putBoolean(KEY_IS_LOGGED_IN, true);
        if (user.getUid() != null) {
            editor.putString(KEY_USER_UID, user.getUid());
        }
        editor.putString(KEY_USER_NAME, user.getNama());
        editor.putString(KEY_USER_EMAIL, user.getEmail());
        editor.putString(KEY_USER_ROLE, user.getRole() != null ? user.getRole().name() : Role.USER.name());
        editor.putString(KEY_USER_PHONE, user.getNoHp());
        editor.putString(KEY_USER_AVATAR, user.getAvatarUrl());
        editor.putString(KEY_USER_BIO, user.getBio());
        editor.putString(KEY_VERIFICATION_STATUS, user.getVerificationStatus() != null ? user.getVerificationStatus().name() : VerificationStatus.NONE.name());
        editor.putString(KEY_CATATAN_REVISI, user.getCatatanRevisi());
        editor.putString(KEY_AUTH_PROVIDER, user.getAuthProvider() != null ? user.getAuthProvider() : "EMAIL");

        if (accessToken != null && !accessToken.isEmpty()) {
            editor.putString(KEY_ACCESS_TOKEN, accessToken);
            SupabaseClient.getInstance().setAccessToken(accessToken);
        }
        if (refreshToken != null && !refreshToken.isEmpty()) {
            editor.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        if (expiresInSeconds > 0) {
            long expiresAt = System.currentTimeMillis() + (expiresInSeconds * 1000);
            editor.putLong(KEY_TOKEN_EXPIRES_AT, expiresAt);
        }
        editor.apply();
    }

    public void saveTokens(String accessToken, String refreshToken, long expiresInSeconds) {
        if (accessToken != null) {
            editor.putString(KEY_ACCESS_TOKEN, accessToken);
            SupabaseClient.getInstance().setAccessToken(accessToken);
        }
        if (refreshToken != null) {
            editor.putString(KEY_REFRESH_TOKEN, refreshToken);
        }
        if (expiresInSeconds > 0) {
            long expiresAt = System.currentTimeMillis() + (expiresInSeconds * 1000);
            editor.putLong(KEY_TOKEN_EXPIRES_AT, expiresAt);
        }
        editor.apply();
    }

    public void updateProfile(String name, String phone, String bio, String avatarUrl) {
        if (name != null) editor.putString(KEY_USER_NAME, name);
        if (phone != null) editor.putString(KEY_USER_PHONE, phone);
        if (bio != null) editor.putString(KEY_USER_BIO, bio);
        if (avatarUrl != null) editor.putString(KEY_USER_AVATAR, avatarUrl);
        editor.apply();
    }

    public void updateProfile(String name, String phone, String avatarUrl) {
        updateProfile(name, phone, getUserBio(), avatarUrl);
    }

    public void updateVerificationStatus(VerificationStatus status, Role newRole) {
        updateVerificationStatus(status, newRole, null);
    }

    public void updateVerificationStatus(VerificationStatus status, Role newRole, String catatanRevisi) {
        if (status != null) {
            editor.putString(KEY_VERIFICATION_STATUS, status.name());
        }
        if (newRole != null) {
            editor.putString(KEY_USER_ROLE, newRole.name());
        }
        if (catatanRevisi != null) {
            editor.putString(KEY_CATATAN_REVISI, catatanRevisi);
        }
        editor.apply();
    }

    public boolean isLoggedIn() {
        return pref.getBoolean(KEY_IS_LOGGED_IN, false) && getUserUid() != null && !getUserUid().isEmpty();
    }

    public String getUserUid() {
        return pref.getString(KEY_USER_UID, null);
    }

    /**
     * Legacy integer ID accessor.
     * Computes a deterministic hash from the UUID for legacy UI checks if needed.
     */
    public int getUserId() {
        String uid = getUserUid();
        return uid != null ? Math.abs(uid.hashCode()) : -1;
    }

    public String getAccessToken() {
        return pref.getString(KEY_ACCESS_TOKEN, null);
    }

    public String getRefreshToken() {
        return pref.getString(KEY_REFRESH_TOKEN, null);
    }

    public boolean isTokenExpired() {
        long expiresAt = pref.getLong(KEY_TOKEN_EXPIRES_AT, 0);
        return expiresAt > 0 && System.currentTimeMillis() >= expiresAt;
    }

    public String getUserName() {
        return pref.getString(KEY_USER_NAME, "Pengguna");
    }

    public String getUserEmail() {
        return pref.getString(KEY_USER_EMAIL, "");
    }

    public String getUserPhone() {
        return pref.getString(KEY_USER_PHONE, "");
    }

    public void setUserPhone(String phone) {
        editor.putString(KEY_USER_PHONE, phone);
        editor.apply();
    }

    public String getUserAvatar() {
        return pref.getString(KEY_USER_AVATAR, "");
    }

    public String getAvatarUrl() {
        return getUserAvatar();
    }

    public String getUserBio() {
        return pref.getString(KEY_USER_BIO, "");
    }

    public Role getUserRole() {
        String roleStr = pref.getString(KEY_USER_ROLE, Role.USER.name());
        return Role.fromString(roleStr);
    }

    public VerificationStatus getVerificationStatus() {
        String statusStr = pref.getString(KEY_VERIFICATION_STATUS, VerificationStatus.NONE.name());
        return VerificationStatus.fromString(statusStr);
    }

    public String getCatatanRevisi() {
        return pref.getString(KEY_CATATAN_REVISI, "");
    }

    public boolean isGoogleAccount() {
        return "GOOGLE".equalsIgnoreCase(pref.getString(KEY_AUTH_PROVIDER, "EMAIL"));
    }

    public boolean isPemilikKost() {
        return getUserRole() == Role.PEMILIK_KOST;
    }

    /** Staf moderasi (Super Admin atau Moderator). */
    public boolean isDeveloper() {
        return getUserRole().isDeveloper();
    }

    public boolean isAdmin() {
        return isDeveloper();
    }

    /** Hanya Super Admin: hapus akun, angkat/cabut moderator. */
    public boolean isSuperAdmin() {
        return getUserRole() == Role.ADMIN;
    }

    public boolean isPencariKost() {
        return getUserRole() == Role.USER;
    }

    public String getActiveRoleMode() {
        return pref.getString(KEY_ACTIVE_ROLE_MODE, null);
    }

    public void setActiveRoleMode(String mode) {
        editor.putString(KEY_ACTIVE_ROLE_MODE, mode);
        editor.apply();
    }

    public boolean isFirstTimeLaunch() {
        return !isOnboardingCompleted() && pref.getBoolean(KEY_IS_FIRST_TIME_LAUNCH, true);
    }

    public void setFirstTimeLaunch(boolean isFirstTime) {
        editor.putBoolean(KEY_IS_FIRST_TIME_LAUNCH, isFirstTime);
        editor.putBoolean(KEY_ONBOARDING_COMPLETED, !isFirstTime);
        editor.apply();
    }

    public boolean isOnboardingCompleted() {
        return pref.getBoolean(KEY_ONBOARDING_COMPLETED, false);
    }

    public void setOnboardingCompleted(boolean completed) {
        editor.putBoolean(KEY_ONBOARDING_COMPLETED, completed);
        editor.putBoolean(KEY_IS_FIRST_TIME_LAUNCH, !completed);
        editor.apply();
    }

    // --- Preferensi notifikasi (disimpan per perangkat, tetap ada setelah logout) ---
    private static final String KEY_NOTIF_CHAT = "notif_chat_enabled";

    public boolean isChatNotificationEnabled() {
        return pref.getBoolean(KEY_NOTIF_CHAT, true);
    }

    public void setChatNotificationEnabled(boolean enabled) {
        editor.putBoolean(KEY_NOTIF_CHAT, enabled);
        editor.apply();
    }

    // --- Manajemen Lokasi Dinamis Pengguna ---
    public boolean hasAskedLocationPermission() {
        return pref.getBoolean("key_loc_permission_asked", false);
    }

    public void setAskedLocationPermission(boolean asked) {
        editor.putBoolean("key_loc_permission_asked", asked);
        editor.apply();
    }

    public boolean hasLocationSaved() {
        return !getUserSelectedLocationDisplay().isEmpty();
    }

    public String getUserSelectedLocationDisplay() {
        return pref.getString("key_loc_display", "");
    }

    public void setUserSelectedLocation(String city, String district, double lat, double lng, String display) {
        editor.putString("key_loc_city", city);
        editor.putString("key_loc_district", district);
        editor.putString("key_loc_lat", String.valueOf(lat));
        editor.putString("key_loc_lng", String.valueOf(lng));
        editor.putString("key_loc_display", display);
        editor.apply();
    }

    public String getUserSelectedCity() {
        return pref.getString("key_loc_city", "");
    }

    public String getUserSelectedDistrict() {
        return pref.getString("key_loc_district", "");
    }

    public double getUserSelectedLat() {
        String s = pref.getString("key_loc_lat", "0");
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return 0.0;
        }
    }

    public double getUserSelectedLng() {
        String s = pref.getString("key_loc_lng", "0");
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return 0.0;
        }
    }

    public void clearUserSelectedLocation() {
        editor.remove("key_loc_city");
        editor.remove("key_loc_district");
        editor.remove("key_loc_lat");
        editor.remove("key_loc_lng");
        editor.remove("key_loc_display");
        editor.apply();
    }

    public void logout() {
        // Best-effort server-side revocation through FastAPI; clear local state
        // immediately so logout still completes when the network is unavailable.
        String accessToken = SupabaseClient.getInstance().getAccessToken();
        if (accessToken != null && !accessToken.isEmpty()) {
            SupabaseClient.getInstance().createAuthService()
                    .signOut("Bearer " + accessToken, "local")
                    .enqueue(new retrofit2.Callback<okhttp3.ResponseBody>() {
                        @Override
                        public void onResponse(
                                retrofit2.Call<okhttp3.ResponseBody> call,
                                retrofit2.Response<okhttp3.ResponseBody> response
                        ) {
                            if (response.body() != null) {
                                response.body().close();
                            }
                            if (response.errorBody() != null) {
                                response.errorBody().close();
                            }
                        }

                        @Override
                        public void onFailure(
                                retrofit2.Call<okhttp3.ResponseBody> call,
                                Throwable error
                        ) {
                            // Local logout must not depend on network availability.
                        }
                    });
        }

        boolean onboardingDone = isOnboardingCompleted();
        boolean askedLoc = hasAskedLocationPermission();
        boolean notifChat = isChatNotificationEnabled();
        String city = getUserSelectedCity();
        String district = getUserSelectedDistrict();
        double lat = getUserSelectedLat();
        double lng = getUserSelectedLng();
        String locDisplay = getUserSelectedLocationDisplay();

        SupabaseClient.getInstance().clearToken();
        clearFavorites();
        editor.clear();
        
        // Preserve device-level onboarding and location preferences
        editor.putBoolean(KEY_ONBOARDING_COMPLETED, onboardingDone);
        editor.putBoolean(KEY_IS_FIRST_TIME_LAUNCH, !onboardingDone);
        editor.putBoolean("key_loc_permission_asked", askedLoc);
        editor.putBoolean(KEY_NOTIF_CHAT, notifChat);
        if (!locDisplay.isEmpty()) {
            editor.putString("key_loc_city", city);
            editor.putString("key_loc_district", district);
            editor.putString("key_loc_lat", String.valueOf(lat));
            editor.putString("key_loc_lng", String.valueOf(lng));
            editor.putString("key_loc_display", locDisplay);
        }
        editor.apply();
    }

    // =========================================================================
    // FAVORITES LOCAL CACHE (Sinkronisasi offline-first untuk Tab Favorit)
    // =========================================================================
    private static final String KEY_FAVORITE_IDS = "key_local_favorite_ids";

    public java.util.Set<String> getFavoriteIds() {
        java.util.Set<String> set = new java.util.HashSet<>();
        if (context != null) {
            set.addAll(com.carikostkita.data.local.FavoriteDiskCache.getFavoriteIds(context));
        }
        java.util.Set<String> prefSet = pref.getStringSet(KEY_FAVORITE_IDS, null);
        if (prefSet != null) set.addAll(prefSet);
        return set;
    }

    public boolean isFavorite(String kostId) {
        if (kostId == null || kostId.isEmpty()) return false;
        if (context != null && com.carikostkita.data.local.FavoriteDiskCache.isFavorite(context, kostId)) {
            return true;
        }
        java.util.Set<String> set = pref.getStringSet(KEY_FAVORITE_IDS, null);
        return set != null && set.contains(kostId);
    }

    public void setFavorite(String kostId, boolean isFav) {
        if (kostId == null || kostId.isEmpty()) return;
        if (!isFav && context != null) {
            com.carikostkita.data.local.FavoriteDiskCache.removeFavorite(context, kostId);
        }
        java.util.Set<String> current = getFavoriteIds();
        if (isFav) {
            current.add(kostId);
        } else {
            current.remove(kostId);
        }
        pref.edit().remove(KEY_FAVORITE_IDS).putStringSet(KEY_FAVORITE_IDS, new java.util.HashSet<>(current)).apply();
    }

    public void addFavoriteIds(java.util.Collection<String> ids) {
        if (ids == null || ids.isEmpty()) return;
        java.util.Set<String> current = getFavoriteIds();
        current.addAll(ids);
        pref.edit().remove(KEY_FAVORITE_IDS).putStringSet(KEY_FAVORITE_IDS, new java.util.HashSet<>(current)).apply();
    }

    public void clearFavorites() {
        if (context != null) {
            com.carikostkita.data.local.FavoriteDiskCache.clearFavorites(context);
        }
        pref.edit().remove(KEY_FAVORITE_IDS).apply();
    }
}
