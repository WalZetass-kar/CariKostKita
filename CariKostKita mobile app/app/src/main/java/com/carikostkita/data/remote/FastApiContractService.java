package com.carikostkita.data.remote;

import com.google.gson.JsonObject;

import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

public interface FastApiContractService {

    @GET("api/v1/contracts")
    Call<JsonObject> listContracts(
            @Query("scope") String scope,
            @Query("page_size") int pageSize
    );

    @POST("api/v1/contracts/from-booking/{bookingId}")
    Call<JsonObject> createDraftFromBooking(
            @Path("bookingId") long bookingId,
            @Body JsonObject body
    );

    @GET("api/v1/contracts/{contractId}")
    Call<JsonObject> getContract(@Path("contractId") long contractId);

    @POST("api/v1/contracts/{contractId}/sign")
    Call<JsonObject> signContract(
            @Path("contractId") long contractId,
            @Body JsonObject body
    );

    @POST("api/v1/contracts/{contractId}/renewal")
    Call<JsonObject> requestRenewal(
            @Path("contractId") long contractId,
            @Body JsonObject body
    );

    @PATCH("api/v1/contracts/renewals/{renewalId}/decision")
    Call<JsonObject> decideRenewal(
            @Path("renewalId") long renewalId,
            @Body JsonObject body
    );

    @POST("api/v1/contracts/reminders/run")
    Call<JsonObject> runDueReminders(@Body JsonObject body);
}
