package com.carikostkita.data.remote;

import com.carikostkita.data.remote.dto.SurveyCreateRequest;
import com.carikostkita.data.remote.dto.SurveyCheckInRequest;
import com.carikostkita.data.remote.dto.SurveyEligibilityResponse;
import com.carikostkita.data.remote.dto.SurveyListResponse;
import com.carikostkita.data.remote.dto.SurveyResponse;
import com.carikostkita.data.remote.dto.SurveyStatusUpdateRequest;
import com.carikostkita.data.remote.dto.SurveySlotCreateRequest;
import com.carikostkita.data.remote.dto.SurveySlotListResponse;
import com.carikostkita.data.remote.dto.SurveySlotUpdateRequest;
import retrofit2.Call;
import retrofit2.http.Body;
import retrofit2.http.GET;
import retrofit2.http.Header;
import retrofit2.http.PATCH;
import retrofit2.http.POST;
import retrofit2.http.Path;
import retrofit2.http.Query;

/** Participant-scoped survey requests via FastAPI. */
public interface FastApiSurveyService {
    @GET("api/v1/surveys/slots")
    Call<SurveySlotListResponse> listSlots(
            @Header("Authorization") String bearerToken,
            @Query("kost_id") long kostId,
            @Query("include_inactive") Boolean includeInactive
    );

    @POST("api/v1/surveys/slots")
    Call<com.carikostkita.data.remote.dto.SurveyResponse> createSlot(@Header("Authorization") String bearerToken, @Body SurveySlotCreateRequest body);

    @PATCH("api/v1/surveys/slots/{slotId}")
    Call<com.carikostkita.data.remote.dto.SurveyResponse> updateSlot(@Header("Authorization") String bearerToken, @Path("slotId") long slotId, @Body SurveySlotUpdateRequest body);
    @GET("api/v1/surveys")
    Call<SurveyListResponse> list(
            @Header("Authorization") String bearerToken,
            @Query("scope") String scope,
            @Query("kost_id") Long kostId,
            @Query("page") int page,
            @Query("page_size") int pageSize
    );

    @POST("api/v1/surveys")
    Call<SurveyResponse> create(
            @Header("Authorization") String bearerToken,
            @Body SurveyCreateRequest body
    );

    @GET("api/v1/surveys/eligibility/{kostId}")
    Call<SurveyEligibilityResponse> reviewEligibility(
            @Header("Authorization") String bearerToken,
            @Path("kostId") long kostId
    );

    @PATCH("api/v1/surveys/{surveyId}")
    Call<SurveyResponse> updateStatus(
            @Header("Authorization") String bearerToken,
            @Path("surveyId") long surveyId,
            @Body SurveyStatusUpdateRequest body
    );

    @POST("api/v1/surveys/check-in")
    Call<SurveyResponse> checkIn(
            @Header("Authorization") String bearerToken,
            @Body SurveyCheckInRequest body
    );
}
