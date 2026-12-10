package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Safe public review fields; internal user ID is intentionally omitted. */
public class ReviewDto {
    @SerializedName("id") public String id;
    @SerializedName("kost_id") public String kostId;
    @SerializedName("nama_user") public String namaUser;
    @SerializedName("rating") public int rating;
    @SerializedName("komentar") public String komentar;
    @SerializedName("created_at") public String createdAt;
    @SerializedName("is_verified_resident") public boolean isVerifiedResident = true;
    @SerializedName("is_verified_stay") public boolean isVerifiedStay;
    @SerializedName("cleanliness_rating") public Integer cleanlinessRating;
    @SerializedName("safety_rating") public Integer safetyRating;
    @SerializedName("accuracy_rating") public Integer accuracyRating;
    @SerializedName("owner_response_rating") public Integer ownerResponseRating;
    @SerializedName("owner_trust_score") public Integer ownerTrustScore;
    @SerializedName("owner_trust_label") public String ownerTrustLabel;
}
