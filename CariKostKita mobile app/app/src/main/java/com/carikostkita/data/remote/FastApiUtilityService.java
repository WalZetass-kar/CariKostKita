package com.carikostkita.data.remote;

import com.carikostkita.data.remote.dto.LivingCostCalculatorRequest;
import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.DELETE;
import retrofit2.http.GET;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.PUT;
import retrofit2.http.Path;

/** Service Retrofit untuk Fitur E (Iqbal): Rincian Utilitas & Kalkulator Biaya Hidup Kost. */
public interface FastApiUtilityService {

    @GET("api/v1/kost/{kostId}/fees")
    Call<JsonObject> listPublicKostFees(@Path("kostId") long kostId);

    @POST("api/v1/utilities/calculator")
    Call<JsonObject> calculateLivingCost(@Body LivingCostCalculatorRequest body);

    @GET("api/v1/owner/kosts/{kostId}/fees")
    Call<JsonObject> listOwnerKostFees(@Path("kostId") long kostId);

    @POST("api/v1/owner/kosts/{kostId}/fees")
    Call<JsonObject> createOwnerKostFee(@Path("kostId") long kostId, @Body JsonObject body);

    @PATCH("api/v1/owner/kosts/{kostId}/fees/{feeId}")
    Call<JsonObject> updateOwnerKostFee(
            @Path("kostId") long kostId,
            @Path("feeId") long feeId,
            @Body JsonObject body
    );

    @DELETE("api/v1/owner/kosts/{kostId}/fees/{feeId}")
    Call<JsonObject> deleteOwnerKostFee(@Path("kostId") long kostId, @Path("feeId") long feeId);

    @GET("api/v1/invoices/{invoiceId}/line-items")
    Call<JsonObject> getInvoiceLineItems(@Path("invoiceId") long invoiceId);

    @PUT("api/v1/invoices/{invoiceId}/line-items")
    Call<JsonObject> replaceInvoiceLineItems(@Path("invoiceId") long invoiceId, @Body JsonObject body);
}
