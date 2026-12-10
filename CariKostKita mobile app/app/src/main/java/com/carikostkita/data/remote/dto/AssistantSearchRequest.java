package com.carikostkita.data.remote.dto;

import com.google.gson.annotations.SerializedName;
import java.util.List;

/** Payload permintaan ke endpoint Hybrid AI Asisten Pencarian Kost (Fitur K). */
public class AssistantSearchRequest {

    public static class Turn {
        @SerializedName("role")
        public String role;

        @SerializedName("text")
        public String text;

        public Turn(String role, String text) {
            this.role = role;
            this.text = text;
        }
    }

    @SerializedName("message")
    public String message;

    @SerializedName("history")
    public List<Turn> history;

    public AssistantSearchRequest(String message, List<Turn> history) {
        this.message = message;
        this.history = history;
    }
}
