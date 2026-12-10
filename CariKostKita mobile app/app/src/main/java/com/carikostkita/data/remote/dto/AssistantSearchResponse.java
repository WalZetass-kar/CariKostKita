package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;
import java.util.List;

/** Respons terstruktur dari POST /api/v1/assistant/search (Fitur K). */
public class AssistantSearchResponse {

    @SerializedName("engine")
    public String engine;

    @SerializedName("intent")
    public String intent;

    @SerializedName("summary_text")
    public String summaryText;

    @SerializedName("campus")
    public String campus;

    @SerializedName("total_found")
    public int totalFound;

    @SerializedName("items")
    public List<KostDto> items;
}
