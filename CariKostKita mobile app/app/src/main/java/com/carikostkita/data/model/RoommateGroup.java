package com.carikostkita.data.model;

import com.google.gson.annotations.SerializedName;

/** Authenticated shared-rental group returned by the V2 roommate API. */
public class RoommateGroup {
    @SerializedName("id") private long id;
    @SerializedName("name") private String name;
    @SerializedName("invite_code") private String inviteCode;
    @SerializedName("monthly_rent_estimate") private double monthlyRentEstimate;
    @SerializedName("max_members") private int maxMembers;
    @SerializedName("member_count") private int memberCount;
    @SerializedName("estimated_share_per_member") private double estimatedSharePerMember;
    @SerializedName("status") private String status;

    public long getId() { return id; }
    public String getName() { return name == null ? "" : name; }
    public String getInviteCode() { return inviteCode == null ? "" : inviteCode; }
    public double getEstimatedSharePerMember() { return estimatedSharePerMember; }
    public int getMemberCount() { return memberCount; }
    public int getMaxMembers() { return maxMembers; }
    public String getStatus() { return status == null ? "OPEN" : status; }
}
