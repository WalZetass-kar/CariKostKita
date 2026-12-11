package com.carikostkita.data.remote;

import com.google.gson.JsonObject;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

public interface FastApiBookingService {

    @POST("api/v1/bookings")
    Call<JsonObject> createBooking(@Body JsonObject body);

    @GET("api/v1/bookings")
    Call<JsonObject> listBookings(
            @Query("scope") String scope,
            @Query("kost_id") Long kostId,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @PATCH("api/v1/bookings/{bookingId}/decision")
    Call<JsonObject> decideBooking(
            @Path("bookingId") long bookingId,
            @Body JsonObject body
    );

    @PATCH("api/v1/bookings/{bookingId}/cancel")
    Call<JsonObject> cancelBooking(@Path("bookingId") long bookingId);

    @GET("api/v1/invoices")
    Call<JsonObject> listInvoices(
            @Query("scope") String scope,
            @Query("status") String status,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @POST("api/v1/invoices/{invoiceId}/submit-proof")
    Call<JsonObject> submitInvoiceProof(
            @Path("invoiceId") long invoiceId,
            @Body JsonObject body
    );

    @PATCH("api/v1/invoices/{invoiceId}/verify")
    Call<JsonObject> verifyInvoice(
            @Path("invoiceId") long invoiceId,
            @Body JsonObject body
    );

    @GET("api/v1/my-kost")
    Call<JsonObject> getMyKost();

    @POST("api/v1/my-kost/tickets")
    Call<JsonObject> submitMyKostTicket(@Body JsonObject body);

    @GET("api/v1/bookings/{bookingId}/contract")
    Call<JsonObject> getBookingContract(@Path("bookingId") long bookingId);

    @POST("api/v1/bookings/{bookingId}/generate-next-invoice")
    Call<JsonObject> generateNextInvoice(@Path("bookingId") long bookingId);

    @GET("api/v1/vouchers/public")
    Call<JsonObject> listPublicVouchers(@Query("kost_id") Long kostId);

    @POST("api/v1/vouchers/validate")
    Call<JsonObject> validateVoucher(@Body JsonObject body);
}
