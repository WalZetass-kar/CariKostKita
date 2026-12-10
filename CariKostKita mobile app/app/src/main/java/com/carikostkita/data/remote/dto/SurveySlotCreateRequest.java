package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

public class SurveySlotCreateRequest {
    @SerializedName("kost_id") public long kostId;
    @SerializedName("starts_at") public String startsAt;
    @SerializedName("ends_at") public String endsAt;

    public SurveySlotCreateRequest(long kostId, String startsAt, String endsAt) {
        this.kostId = kostId;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
    }
}
