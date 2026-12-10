package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Caller supplies only the listing and desired time; participant IDs are server-derived. */
public class SurveyCreateRequest {
    @SerializedName("kost_id") public long kostId;
    @SerializedName("jadwal") public String jadwal;
    @SerializedName("slot_id") public Long slotId;
    @SerializedName("catatan") public String catatan;

    public SurveyCreateRequest(long kostId, String jadwal, String catatan) {
        this.kostId = kostId;
        this.jadwal = jadwal;
        this.catatan = catatan;
    }

    /** Slot-backed requests let the server derive jadwal from owner availability. */
    public SurveyCreateRequest(long kostId, long slotId, String catatan) {
        this.kostId = kostId;
        this.slotId = slotId;
        this.catatan = catatan;
    }
}
