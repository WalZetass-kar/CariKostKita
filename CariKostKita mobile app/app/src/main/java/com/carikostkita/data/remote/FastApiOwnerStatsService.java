package com.carikostkita.data.remote;

import com.google.gson.JsonObject;
import okhttp3.ResponseBody;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

/** Owner aggregates are resolved from the authenticated identity, never a client owner ID. */
public interface FastApiOwnerStatsService {
    @GET("api/v1/me/owner-stats/favorites")
    Call<JsonObject> getMyFavoriteCount(@Header("Authorization") String bearerToken);

    @GET("api/v1/me/owner-stats/kost-breakdown")
    Call<JsonObject> getMyKostBreakdown();

    @GET("api/v1/owner/ledger/summary")
    Call<JsonObject> getLedgerSummary(
            @Query("kost_id") Long kostId,
            @Query("year") Integer year,
            @Query("month") Integer month
    );

    @GET("api/v1/owner/ledger/expenses")
    Call<JsonObject> listLedgerExpenses(
            @Query("kost_id") Long kostId,
            @Query("year") Integer year,
            @Query("month") Integer month
    );

    @POST("api/v1/owner/ledger/expenses")
    Call<JsonObject> createLedgerExpense(@Body JsonObject body);

    @DELETE("api/v1/owner/ledger/expenses/{expenseId}")
    Call<JsonObject> deleteLedgerExpense(@Path("expenseId") long expenseId);

    @GET("api/v1/owner/ledger/export")
    Call<ResponseBody> exportLedgerCsv(
            @Query("kost_id") Long kostId,
            @Query("year") Integer year,
            @Query("month") Integer month
    );
}
