package com.carikostkita.data.repository;

import android.content.Context;
import com.carikostkita.data.model.SurveyRequest;
import com.carikostkita.data.model.SurveyKostOption;
import com.carikostkita.data.model.SurveySlot;
import com.carikostkita.data.remote.FastApiOwnerKostService;
import com.carikostkita.data.remote.FastApiSurveyService;
import com.carikostkita.data.remote.SupabaseClient;
import com.carikostkita.data.remote.dto.SurveyCreateRequest;
import com.carikostkita.data.remote.dto.SurveyCheckInRequest;
import com.carikostkita.data.remote.dto.SurveyDto;
import com.carikostkita.data.remote.dto.SurveyListResponse;
import com.carikostkita.data.remote.dto.SurveyResponse;
import com.carikostkita.data.remote.dto.SurveyStatusUpdateRequest;
import com.carikostkita.data.remote.dto.SurveySlotCreateRequest;
import com.carikostkita.data.remote.dto.SurveySlotDto;
import com.carikostkita.data.remote.dto.SurveySlotListResponse;
import com.carikostkita.data.remote.dto.SurveySlotUpdateRequest;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import retrofit2.Response;

/** Survey operations use FastAPI; identities and allowed transitions are server-derived. */
public class SurveyRepository extends BaseRepository {

    private final FastApiSurveyService service;
    private final FastApiOwnerKostService ownerKostService;

    public SurveyRepository(Context context) {
        super(context);
        service = SupabaseClient.getInstance().createSurveyService();
        ownerKostService = SupabaseClient.getInstance().createOwnerKostService();
    }

    private String bearer() throws IOException {
        String token = session.getAccessToken();
        if (token == null || token.isEmpty()) throw new IOException("Sesi kamu sudah berakhir. Silakan masuk lagi.");
        if (session.isTokenExpired()) token = SupabaseClient.getInstance().refreshTokenBlocking(token);
        if (token == null || token.isEmpty()) throw new IOException("Sesi kamu sudah berakhir. Silakan masuk lagi.");
        return "Bearer " + token;
    }

    private static long numericId(String value, String label) throws IOException {
        try {
            long id = Long.parseLong(value);
            if (id <= 0) throw new NumberFormatException("non-positive ID");
            return id;
        } catch (Exception e) {
            throw new IOException(label + " tidak valid.", e);
        }
    }

    public void request(String kostId, String jadwalIso, String catatan, DataCallback<SurveyRequest> callback) {
        async("requestSurvey", callback, () -> {
            Response<SurveyResponse> response = service.create(
                    bearer(), new SurveyCreateRequest(numericId(kostId, "ID kost"), jadwalIso, catatan)
            ).execute();
            SurveyResponse body = check("requestSurvey", response);
            if (body == null || body.data == null) return null;
            new AnalyticsRepository(context).log(AnalyticsRepository.SURVEY_REQUEST, kostId);
            return map(body.data);
        });
    }

    public void requestSlot(String kostId, String slotId, String catatan, DataCallback<SurveyRequest> callback) {
        async("requestSurveySlot", callback, () -> {
            Response<SurveyResponse> response = service.create(bearer(), new SurveyCreateRequest(
                    numericId(kostId, "ID kost"), numericId(slotId, "ID slot"), catatan)).execute();
            SurveyResponse body = check("requestSurveySlot", response);
            if (body == null || body.data == null) return null;
            new AnalyticsRepository(context).log(AnalyticsRepository.SURVEY_REQUEST, kostId);
            return map(body.data);
        });
    }

    public void listSlots(String kostId, DataCallback<List<SurveySlot>> callback) {
        listSlots(kostId, false, callback);
    }

    public void listSlots(String kostId, boolean includeInactive, DataCallback<List<SurveySlot>> callback) {
        async("listSurveySlots", callback, () -> {
            Response<SurveySlotListResponse> response = service.listSlots(
                    bearer(), numericId(kostId, "ID kost"), includeInactive ? Boolean.TRUE : null
            ).execute();
            SurveySlotListResponse body = check("listSurveySlots", response);
            List<SurveySlot> result = new ArrayList<>();
            if (body != null && body.data != null) for (SurveySlotDto dto : body.data) result.add(mapSlot(dto));
            return result;
        });
    }

    public void createSlot(String kostId, String startsAt, String endsAt, DataCallback<Boolean> callback) {
        async("createSurveySlot", callback, () -> {
            Response<SurveyResponse> response = service.createSlot(bearer(), new SurveySlotCreateRequest(
                    numericId(kostId, "ID kost"), startsAt, endsAt)).execute();
            return check("createSurveySlot", response) != null;
        });
    }

    public void updateSlot(String slotId, boolean isActive, DataCallback<Boolean> callback) {
        async("updateSurveySlot", callback, () -> {
            Response<SurveyResponse> response = service.updateSlot(bearer(), numericId(slotId, "ID slot"), new SurveySlotUpdateRequest(isActive)).execute();
            return check("updateSurveySlot", response) != null;
        });
    }

    public void listOwnerKosts(DataCallback<List<SurveyKostOption>> callback) {
        async("listOwnerKostsForSurvey", callback, () -> {
            Response<JsonObject> response = ownerKostService.listMyOwnerKosts(bearer(), 1, 100).execute();
            JsonObject body = check("listOwnerKostsForSurvey", response);
            List<SurveyKostOption> result = new ArrayList<>();
            JsonArray rows = body != null && body.has("data") && body.get("data").isJsonArray() ? body.getAsJsonArray("data") : null;
            if (rows != null) for (JsonElement element : rows) {
                if (!element.isJsonObject()) continue;
                JsonObject row = element.getAsJsonObject();
                if (!row.has("id")) continue;
                SurveyKostOption option = new SurveyKostOption();
                option.id = row.get("id").getAsString();
                option.name = row.has("name") && !row.get("name").isJsonNull() ? row.get("name").getAsString()
                        : row.has("nama_kost") && !row.get("nama_kost").isJsonNull() ? row.get("nama_kost").getAsString() : "Kost #" + option.id;
                result.add(option);
            }
            return result;
        });
    }

    /** Scope is a view filter; the server always applies verified participant ID and database RLS. */
    public void list(boolean asSeeker, DataCallback<List<SurveyRequest>> callback) {
        async("listSurveys", callback, () -> {
            Response<SurveyListResponse> response = service.list(
                    bearer(), asSeeker ? "seeker" : "owner", null, 1, 100
            ).execute();
            SurveyListResponse body = check("listSurveys", response);
            List<SurveyRequest> result = new ArrayList<>();
            if (body != null && body.data != null) {
                for (SurveyDto survey : body.data) result.add(map(survey));
            }
            return result;
        });
    }

    /** Latest survey by the authenticated seeker for a kost. */
    public void findMineForKost(String kostId, DataCallback<SurveyRequest> callback) {
        async("findSurvey", callback, () -> {
            Response<SurveyListResponse> response = service.list(
                    bearer(), "seeker", numericId(kostId, "ID kost"), 1, 20
            ).execute();
            SurveyListResponse body = check("findSurvey", response);
            return body == null || body.data == null || body.data.isEmpty() ? null : map(body.data.get(0));
        });
    }

    public void updateStatus(String id, String status, String alasan, DataCallback<Boolean> callback) {
        async("updateSurvey", callback, () -> {
            Response<SurveyResponse> response = service.updateStatus(
                    bearer(), numericId(id, "ID survei"), new SurveyStatusUpdateRequest(status, alasan)
            ).execute();
            SurveyResponse body = check("updateSurvey", response);
            return body != null && body.data != null;
        });
    }

    /** QR ticket is verified server-side against the authenticated owner. */
    public void checkIn(String qrToken, DataCallback<Boolean> callback) {
        async("checkInSurvey", callback, () -> {
            Response<SurveyResponse> response = service.checkIn(bearer(), new SurveyCheckInRequest(qrToken)).execute();
            SurveyResponse body = check("checkInSurvey", response);
            return body != null && body.data != null;
        });
    }

    private static SurveyRequest map(SurveyDto dto) {
        SurveyRequest survey = new SurveyRequest();
        survey.id = dto.id;
        survey.kostId = dto.kostId;
        survey.namaKost = dto.namaKost;
        survey.pencariId = dto.pencariId;
        survey.ownerId = dto.ownerId;
        survey.jadwal = dto.jadwal;
        survey.catatan = dto.catatan;
        survey.status = dto.status;
        survey.alasan = dto.alasan;
        survey.slotId = dto.slotId;
        survey.qrToken = dto.qrToken;
        survey.qrIssuedAt = dto.qrIssuedAt;
        survey.checkedInAt = dto.checkedInAt;
        survey.createdAt = dto.createdAt;
        return survey;
    }

    private static SurveySlot mapSlot(SurveySlotDto dto) {
        SurveySlot slot = new SurveySlot();
        slot.id = dto.id;
        slot.kostId = dto.kostId;
        slot.startsAt = dto.startsAt;
        slot.endsAt = dto.endsAt;
        slot.isActive = dto.isActive;
        return slot;
    }
}
