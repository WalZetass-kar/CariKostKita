package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

public class SurveySlotUpdateRequest {
    @SerializedName("is_active") public boolean isActive;

    public SurveySlotUpdateRequest(boolean isActive) { this.isActive = isActive; }
}
