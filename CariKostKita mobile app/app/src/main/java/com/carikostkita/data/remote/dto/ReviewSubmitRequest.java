package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Identity and display name are derived by FastAPI, never accepted from the app. */
public class ReviewSubmitRequest {
    @SerializedName("rating") public int rating;
    @SerializedName("komentar") public String komentar;
    @SerializedName("cleanliness_rating") public Integer cleanlinessRating;
    @SerializedName("safety_rating") public Integer safetyRating;
    @SerializedName("accuracy_rating") public Integer accuracyRating;
    @SerializedName("owner_response_rating") public Integer ownerResponseRating;

    public ReviewSubmitRequest(int rating, String komentar) {
        this.rating = rating;
        this.komentar = komentar;
    }

    public ReviewSubmitRequest(int rating, String komentar, int cleanlinessRating, int safetyRating, int accuracyRating, int ownerResponseRating) {
        this(rating, komentar);
        this.cleanlinessRating = cleanlinessRating;
        this.safetyRating = safetyRating;
        this.accuracyRating = accuracyRating;
        this.ownerResponseRating = ownerResponseRating;
    }
}
