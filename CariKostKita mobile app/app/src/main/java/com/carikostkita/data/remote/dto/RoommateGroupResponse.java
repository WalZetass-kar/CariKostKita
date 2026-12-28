package com.carikostkita.data.remote.dto;

import com.carikostkita.data.model.RoommateGroup;
import com.google.gson.annotations.SerializedName;
import java.util.List;

public class RoommateGroupResponse {
    @SerializedName("data") public RoommateGroup data;

    public static class ListResponse {
        @SerializedName("data") public List<RoommateGroup> data;
    }
}
