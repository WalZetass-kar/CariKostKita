package com.carikostkita.data.remote;

import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

/** Fitur L (Ihwal): Layanan API Cerita Anak Kost (Postingan Komunitas Pencari). */
public interface FastApiStoryService {

    @GET("api/v1/stories")
    Call<JsonObject> listStories(
            @Query("category") String category,
            @Query("area_tag") String areaTag,
            @Query("q") String query,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @POST("api/v1/stories")
    Call<JsonObject> createStory(@Body JsonObject body);

    @DELETE("api/v1/stories/{storyId}")
    Call<JsonObject> deleteStory(@Path("storyId") long storyId);

    @POST("api/v1/stories/{storyId}/like")
    Call<JsonObject> toggleLike(@Path("storyId") long storyId);

    @GET("api/v1/stories/{storyId}/comments")
    Call<JsonObject> listComments(
            @Path("storyId") long storyId,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @POST("api/v1/stories/{storyId}/comments")
    Call<JsonObject> createComment(
            @Path("storyId") long storyId,
            @Body JsonObject body
    );

    @POST("api/v1/stories/{storyId}/report")
    Call<JsonObject> reportStory(
            @Path("storyId") long storyId,
            @Body JsonObject body
    );
}
