package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;
import java.util.ArrayList;
import java.util.List;

/** Request body untuk POST /api/v1/utilities/calculator (Fitur E). */
public class LivingCostCalculatorRequest {
    @SerializedName("kost_id")
    public long kostId;

    @SerializedName("room_id")
    public Long roomId;

    @SerializedName("campus_code")
    public String campusCode;

    @SerializedName("transport_mode")
    public String transportMode;

    @SerializedName("commute_days_per_month")
    public int commuteDaysPerMonth;

    @SerializedName("selected_optional_fee_ids")
    public List<Long> selectedOptionalFeeIds = new ArrayList<>();

    @SerializedName("extra_monthly_budget")
    public double extraMonthlyBudget;

    public LivingCostCalculatorRequest(
            long kostId,
            String campusCode,
            String transportMode,
            int commuteDaysPerMonth,
            double extraMonthlyBudget
    ) {
        this.kostId = kostId;
        this.campusCode = campusCode;
        this.transportMode = transportMode;
        this.commuteDaysPerMonth = commuteDaysPerMonth;
        this.extraMonthlyBudget = extraMonthlyBudget;
    }
}
