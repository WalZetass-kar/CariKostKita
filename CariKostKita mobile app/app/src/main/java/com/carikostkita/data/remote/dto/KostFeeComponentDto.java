package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Additive/nullable DTO untuk komponen biaya utilitas kost (Fitur E). */
public class KostFeeComponentDto {
    @SerializedName("id")
    public Long id;

    @SerializedName("kost_id")
    public Long kostId;

    @SerializedName("name")
    public String name;

    @SerializedName("category")
    public String category;

    @SerializedName("billing_type")
    public String billingType;

    @SerializedName("amount")
    public Double amount;

    @SerializedName("unit_label")
    public String unitLabel;

    @SerializedName("is_mandatory")
    public Boolean isMandatory;

    @SerializedName("is_active")
    public Boolean isActive;

    @SerializedName("notes")
    public String notes;
}
