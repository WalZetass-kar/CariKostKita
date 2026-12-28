package com.carikostkita.data.repository;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import com.carikostkita.data.model.RoommatePost;
import com.carikostkita.data.model.RoommateGroup;
import com.carikostkita.data.remote.FastApiKostService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.RoommateListResponse;
import com.carikostkita.data.remote.dto.RoommateResponse;
import com.carikostkita.data.remote.dto.RoommateGroupRequest;
import com.carikostkita.data.remote.dto.RoommateGroupResponse;
import com.carikostkita.data.remote.dto.RoommateJoinRequest;
import com.carikostkita.util.ErrorMessages;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import retrofit2.Response;

/**
 * Repository handling Roommate Matchmaker operations.
 */
public class RoommateRepository {

    private static final String TAG = "RoommateRepo";

    private final FastApiKostService kostService;
    private final ExecutorService executor;
    private final Handler mainHandler;

    public RoommateRepository(Context context) {
        this.kostService = SupabaseClient.getInstance().createKostService();
        this.executor = Executors.newSingleThreadExecutor();
        this.mainHandler = new Handler(Looper.getMainLooper());
    }

    public void getRoommates(String campus, String gender, Integer maxBudget, String query,
                             DataCallback<List<RoommatePost>> callback) {
        executor.execute(() -> {
            try {
                String cleanCampus = (campus == null || campus.equalsIgnoreCase("Semua")) ? null : campus;
                String cleanGender = (gender == null || gender.equalsIgnoreCase("Semua")) ? null : gender;
                Response<RoommateListResponse> res = kostService.listRoommates(
                        cleanCampus, cleanGender, maxBudget, query, 1, 50).execute();

                if (res.isSuccessful() && res.body() != null && res.body().data != null) {
                    List<RoommatePost> list = res.body().data;
                    mainHandler.post(() -> callback.onSuccess(list));
                } else {
                    mainHandler.post(() -> callback.onError("Gagal memuat teman sekamar."));
                }
            } catch (Exception e) {
                Log.e(TAG, "getRoommates error", e);
                mainHandler.post(() -> callback.onError(ErrorMessages.fromException("getRoommates", e)));
            }
        });
    }

    public void createRoommatePost(RoommatePost post, DataCallback<RoommatePost> callback) {
        executor.execute(() -> {
            try {
                Response<RoommateResponse> res = kostService.createRoommate(post).execute();
                if (res.isSuccessful() && res.body() != null && res.body().data != null) {
                    RoommatePost created = res.body().data;
                    mainHandler.post(() -> callback.onSuccess(created));
                } else {
                    mainHandler.post(() -> callback.onError("Gagal menerbitkan postingan teman sekamar."));
                }
            } catch (Exception e) {
                Log.e(TAG, "createRoommate error", e);
                mainHandler.post(() -> callback.onError(ErrorMessages.fromException("createRoommate", e)));
            }
        });
    }

    public void getMyGroups(DataCallback<List<RoommateGroup>> callback) {
        executor.execute(() -> {
            try {
                Response<RoommateGroupResponse.ListResponse> res = kostService.listMyRoommateGroups().execute();
                if (res.isSuccessful() && res.body() != null && res.body().data != null) {
                    mainHandler.post(() -> callback.onSuccess(res.body().data));
                } else mainHandler.post(() -> callback.onError("Gagal memuat grup patungan."));
            } catch (Exception e) { mainHandler.post(() -> callback.onError(ErrorMessages.fromException("getMyGroups", e))); }
        });
    }

    public void createGroup(String name, String area, int rent, int maxMembers, DataCallback<RoommateGroup> callback) {
        executor.execute(() -> {
            try {
                Response<RoommateGroupResponse> res = kostService.createRoommateGroup(new RoommateGroupRequest(name, area, rent, maxMembers)).execute();
                if (res.isSuccessful() && res.body() != null && res.body().data != null) mainHandler.post(() -> callback.onSuccess(res.body().data));
                else mainHandler.post(() -> callback.onError("Gagal membuat grup patungan."));
            } catch (Exception e) { mainHandler.post(() -> callback.onError(ErrorMessages.fromException("createGroup", e))); }
        });
    }

    public void joinGroup(String inviteCode, DataCallback<RoommateGroup> callback) {
        executor.execute(() -> {
            try {
                Response<RoommateGroupResponse> res = kostService.joinRoommateGroup(new RoommateJoinRequest(inviteCode)).execute();
                if (res.isSuccessful() && res.body() != null && res.body().data != null) mainHandler.post(() -> callback.onSuccess(res.body().data));
                else mainHandler.post(() -> callback.onError("Kode undangan tidak valid atau grup penuh."));
            } catch (Exception e) { mainHandler.post(() -> callback.onError(ErrorMessages.fromException("joinGroup", e))); }
        });
    }

    public void getCompatibility(String postId, DataCallback<Integer> callback) {
        executor.execute(() -> {
            try {
                Response<com.google.gson.JsonObject> res = kostService.roommateCompatibility(postId).execute();
                if (res.isSuccessful() && res.body() != null && res.body().has("data") && res.body().getAsJsonObject("data").has("score")) {
                    mainHandler.post(() -> callback.onSuccess(res.body().getAsJsonObject("data").get("score").isJsonNull() ? -1 : res.body().getAsJsonObject("data").get("score").getAsInt()));
                } else mainHandler.post(() -> callback.onError("Lengkapi iklan Anda untuk melihat kecocokan."));
            } catch (Exception e) { mainHandler.post(() -> callback.onError(ErrorMessages.fromException("compatibility", e))); }
        });
    }
}
