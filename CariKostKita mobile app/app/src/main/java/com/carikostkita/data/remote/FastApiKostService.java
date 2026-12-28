package com.carikostkita.data.remote;

import com.carikostkita.data.model.RoommatePost;
import com.carikostkita.data.remote.dto.KostDetailResponse;
import com.carikostkita.data.remote.dto.KostListResponse;
import com.carikostkita.data.remote.dto.RoommateListResponse;
import com.carikostkita.data.remote.dto.RoommateResponse;
import com.carikostkita.data.remote.dto.RoommateGroupRequest;
import com.carikostkita.data.remote.dto.RoommateGroupResponse;
import com.carikostkita.data.remote.dto.RoommateJoinRequest;
import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;
import retrofit2.http.Query;

/** Public catalog and community endpoints backed by FastAPI /api/v1. */
public interface FastApiKostService {
    @GET("api/v1/kost")
    Call<KostListResponse> listPublicKosts(
            @Query("q") String query,
            @Query("provinsi") String provinsi,
            @Query("kota") String kota,
            @Query("kecamatan") String kecamatan,
            @Query("tipe_kost") String tipeKost,
            @Query("harga_min") Double hargaMin,
            @Query("harga_max") Double hargaMax,
            @Query("fasilitas") String fasilitas,
            @Query("hanya_tersedia") Boolean hanyaTersedia,
            @Query("sort") String sort,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @GET("api/v1/kost/{kostId}")
    Call<KostDetailResponse> readPublicKost(@Path("kostId") String kostId);

    @GET("api/v1/kost/{kostId}/rooms")
    Call<com.google.gson.JsonObject> listPublicRooms(@Path("kostId") String kostId);

    @GET("api/v1/kost/smart-match")
    Call<com.google.gson.JsonObject> smartMatch(
            @Query("max_budget") Double maxBudget,
            @Query("campus") String campus,
            @Query("category") String category,
            @Query("limit") int limit
    );

    @GET("api/v1/roommates")
    Call<RoommateListResponse> listRoommates(
            @Query("campus") String campus,
            @Query("gender") String gender,
            @Query("max_budget") Integer maxBudget,
            @Query("q") String query,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @GET("api/v1/roommates/{id}")
    Call<RoommateResponse> getRoommate(@Path("id") String id);

    @POST("api/v1/roommates")
    Call<RoommateResponse> createRoommate(@Body RoommatePost post);

    @GET("api/v1/recommendations/campuses")
    Call<JsonObject> listRecommendationCampuses();

    @GET("api/v1/recommendations/preferences")
    Call<JsonObject> getSearchPreferences();

    @PUT("api/v1/recommendations/preferences")
    Call<JsonObject> updateSearchPreferences(@Body JsonObject payload);

    @POST("api/v1/recommendations/score")
    Call<JsonObject> scoreRecommendations(@Body JsonObject payload);

    @GET("api/v1/recommendations/compare")
    Call<JsonObject> compareKosts(
            @Query("ids") String ids,
            @Query("campus") String campus
    );

    @POST("api/v1/waitlists")
    Call<JsonObject> joinWaitlist(@Body JsonObject payload);

    @GET("api/v1/waitlists/my")
    Call<JsonObject> listMyWaitlists();

    @GET("api/v1/waitlists/status/{kostId}")
    Call<JsonObject> getWaitlistStatus(@Path("kostId") String kostId);

    @DELETE("api/v1/waitlists/{kostId}")
    Call<JsonObject> cancelWaitlist(@Path("kostId") String kostId);

    @GET("api/v1/roommates/groups/mine")
    Call<RoommateGroupResponse.ListResponse> listMyRoommateGroups();

    @POST("api/v1/roommates/groups")
    Call<RoommateGroupResponse> createRoommateGroup(@Body RoommateGroupRequest request);

    @POST("api/v1/roommates/groups/join")
    Call<RoommateGroupResponse> joinRoommateGroup(@Body RoommateJoinRequest request);

    @GET("api/v1/roommates/matches/{id}")
    Call<JsonObject> roommateCompatibility(@Path("id") String id);
}
