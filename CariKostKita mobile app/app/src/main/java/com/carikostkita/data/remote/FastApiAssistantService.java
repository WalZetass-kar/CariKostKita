package com.carikostkita.data.remote;

import com.carikostkita.data.remote.dto.AssistantSearchRequest;
import com.carikostkita.data.remote.dto.AssistantSearchResponse;
import com.carikostkita.data.remote.dto.ReviewSummaryResponse;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.POST;
import retrofit2.http.Path;

/** Service Retrofit untuk Fitur K: Asisten AI Pencarian Kost & Ringkasan Pro-Kontra Ulasan. */
public interface FastApiAssistantService {

    @POST("api/v1/assistant/search")
    Call<AssistantSearchResponse> search(@Body AssistantSearchRequest body);

    @GET("api/v1/kost/{kostId}/reviews/summary")
    Call<ReviewSummaryResponse> getReviewSummary(@Path("kostId") long kostId);
}
