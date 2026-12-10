package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

public class SurveySlotDto {
    @SerializedName("id") public String id;
    @SerializedName("kost_id") public String kostId;
    @SerializedName("starts_at") public String startsAt;
    @SerializedName("ends_at") public String endsAt;
    @SerializedName("is_active") public boolean isActive;
}
