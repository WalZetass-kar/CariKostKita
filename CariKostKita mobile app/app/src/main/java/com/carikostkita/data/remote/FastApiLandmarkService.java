package com.carikostkita.data.remote;

import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.http.GET;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

/** Service Retrofit untuk Fitur J (Iqbal): Indikator Lingkungan, Halte Trans Metro Pekanbaru & Fasilitas Sekitar. */
public interface FastApiLandmarkService {

    @GET("api/v1/landmarks")
    Call<JsonObject> listPublicLandmarks(
            @Query("category") String category,
            @Query("district") String district,
            @Query("q") String query,
            @Query("limit") Integer limit
    );

    @GET("api/v1/kost/{kostId}/landmarks")
    Call<JsonObject> getKostLandmarks(
            @Path("kostId") long kostId,
            @Query("radius_km") Double radiusKm,
            @Query("category") String category,
            @Query("limit") Integer limit
    );

    @POST("api/v1/landmarks/sync/{kostId}")
    Call<JsonObject> syncKostLandmarkDistances(@Path("kostId") long kostId);
}
