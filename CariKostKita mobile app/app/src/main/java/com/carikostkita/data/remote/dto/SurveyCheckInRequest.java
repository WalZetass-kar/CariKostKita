package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Only the QR ticket value is submitted; the owner identity remains server-derived. */
public class SurveyCheckInRequest {
    @SerializedName("qr_token") public String qrToken;

    public SurveyCheckInRequest(String qrToken) {
        this.qrToken = qrToken;
    }
}
