package com.carikostkita.data.remote.dto;

/** Request deliberately omits creator/user identity; API derives it from JWT. */
public class RoommateGroupRequest {
    public String name;
    public String target_area;
    public int monthly_rent_estimate;
    public int max_members;

    public RoommateGroupRequest(String name, String targetArea, int rent, int maxMembers) {
        this.name = name;
        this.target_area = targetArea;
        this.monthly_rent_estimate = rent;
        this.max_members = maxMembers;
    }
}
