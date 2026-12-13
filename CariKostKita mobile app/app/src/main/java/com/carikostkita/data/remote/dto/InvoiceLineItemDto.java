package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;

/** Additive/nullable DTO untuk rincian item tagihan invoice (Fitur E). */
public class InvoiceLineItemDto {
    @SerializedName("id")
    public Long id;

    @SerializedName("invoice_id")
    public Long invoiceId;

    @SerializedName("fee_component_id")
    public Long feeComponentId;

    @SerializedName("item_type")
    public String itemType;

    @SerializedName("description")
    public String description;

    @SerializedName("quantity")
    public Double quantity;

    @SerializedName("unit_price")
    public Double unitPrice;

    @SerializedName("amount")
    public Double amount;

    @SerializedName("notes")
    public String notes;
}
