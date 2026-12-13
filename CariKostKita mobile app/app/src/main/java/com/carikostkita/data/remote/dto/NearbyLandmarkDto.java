package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Additive/nullable DTO untuk titik fasilitas sekitar & Halte Trans Metro Pekanbaru (Fitur J). */
public class NearbyLandmarkDto {
    @SerializedName(value = "landmark_id", alternate = {"id"})
    public Long landmarkId;

    @SerializedName("code")
    public String code;

    @SerializedName("name")
    public String name;

    @SerializedName("category")
    public String category;

    @SerializedName("corridor_info")
    public String corridorInfo;

    @SerializedName("address")
    public String address;

    @SerializedName("district")
    public String district;

    @SerializedName("latitude")
    public Double latitude;

    @SerializedName("longitude")
    public Double longitude;

    @SerializedName("distance_km")
    public Double distanceKm;

    @SerializedName("walking_minutes")
    public Integer walkingMinutes;

    @SerializedName("driving_minutes")
    public Integer drivingMinutes;
}
