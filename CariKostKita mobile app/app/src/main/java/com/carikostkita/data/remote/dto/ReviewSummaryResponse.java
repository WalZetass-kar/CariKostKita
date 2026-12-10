package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;
import java.util.List;

/** Respons ringkasan Pro-Kontra ulasan dari GET /api/v1/kost/{id}/reviews/summary (Fitur K). */
public class ReviewSummaryResponse {

    @SerializedName("kost_id")
    public long kostId;

    @SerializedName("total_reviews")
    public int totalReviews;

    @SerializedName("average_rating")
    public double averageRating;

    @SerializedName("engine")
    public String engine;

    @SerializedName("pros")
    public List<String> pros;

    @SerializedName("cons")
    public List<String> cons;

    @SerializedName("summary_text")
    public String summaryText;
}
