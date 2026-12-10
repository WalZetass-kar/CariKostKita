package com.carikostkita.data.model;

/** Ulasan penghuni yang sudah menyelesaikan survei. */
public class Review {
    public String id;
    public String kostId;
    public String userId;
    public String namaUser;
    public int rating;
    public String komentar;
    public String createdAt;
    public boolean isVerifiedResident = true;
    public boolean isVerifiedStay;
    public Integer cleanlinessRating;
    public Integer safetyRating;
    public Integer accuracyRating;
    public Integer ownerResponseRating;
    public Integer ownerTrustScore;
    public String ownerTrustLabel;
}
