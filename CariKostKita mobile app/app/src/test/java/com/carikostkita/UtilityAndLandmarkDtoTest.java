package com.carikostkita;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import com.carikostkita.data.remote.dto.InvoiceLineItemDto;
import com.carikostkita.data.remote.dto.KostFeeComponentDto;
import com.carikostkita.data.remote.dto.LivingCostCalculatorRequest;
import com.carikostkita.data.remote.dto.NearbyLandmarkDto;
import com.google.gson.Gson;
import org.junit.Test;

/** Unit test JUnit untuk DTO additive/nullable Fitur E & Fitur J (kompatibilitas v1.0). */
public class UtilityAndLandmarkDtoTest {

    private final Gson gson = new Gson();

    @Test
    public void kostFeeComponentDto_handlesFullAndSparseV1Payload() {
        String fullJson = "{\"id\":11,\"kost_id\":100,\"name\":\"Listrik Token\",\"category\":\"LISTRIK\","
                + "\"billing_type\":\"USAGE_ESTIMATE\",\"amount\":150000,\"unit_label\":\"per bulan\","
                + "\"is_mandatory\":true,\"is_active\":true}";
        KostFeeComponentDto dto = gson.fromJson(fullJson, KostFeeComponentDto.class);
        assertNotNull(dto);
        assertEquals(Long.valueOf(11L), dto.id);
        assertEquals("Listrik Token", dto.name);
        assertEquals(Double.valueOf(150000.0), dto.amount);
        assertTrue(dto.isMandatory);

        KostFeeComponentDto sparse = gson.fromJson("{}", KostFeeComponentDto.class);
        assertNotNull(sparse);
        assertNull(sparse.id);
        assertNull(sparse.amount);
    }

    @Test
    public void invoiceLineItemDto_handlesNullFeeComponentId() {
        String json = "{\"id\":5,\"invoice_id\":401,\"fee_component_id\":null,"
                + "\"item_type\":\"BASE_RENT\",\"description\":\"Sewa Kamar\",\"quantity\":1,\"unit_price\":800000,\"amount\":800000}";
        InvoiceLineItemDto dto = gson.fromJson(json, InvoiceLineItemDto.class);
        assertNotNull(dto);
        assertEquals(Long.valueOf(401L), dto.invoiceId);
        assertNull(dto.feeComponentId);
        assertEquals(Double.valueOf(800000.0), dto.amount);
    }

    @Test
    public void nearbyLandmarkDto_supportsLandmarkIdAndIdAlternate() {
        String nearbyJson = "{\"landmark_id\":9,\"code\":\"TMP_UNRI_PANAM\",\"name\":\"Halte TMP UNRI\","
                + "\"category\":\"HALTE_TMP\",\"corridor_info\":\"Koridor 4A\",\"distance_km\":0.65,\"walking_minutes\":9}";
        NearbyLandmarkDto nearby = gson.fromJson(nearbyJson, NearbyLandmarkDto.class);
        assertEquals(Long.valueOf(9L), nearby.landmarkId);
        assertEquals("HALTE_TMP", nearby.category);
        assertEquals(Integer.valueOf(9), nearby.walkingMinutes);

        String listJson = "{\"id\":12,\"name\":\"Universitas Riau\",\"category\":\"KAMPUS\"}";
        NearbyLandmarkDto listed = gson.fromJson(listJson, NearbyLandmarkDto.class);
        assertEquals(Long.valueOf(12L), listed.landmarkId);
        assertNull(listed.corridorInfo);
    }

    @Test
    public void livingCostCalculatorRequest_serializesExpectedContractFields() {
        LivingCostCalculatorRequest req =
                new LivingCostCalculatorRequest(100L, "UNRI", "TRANS_METRO", 22, 650000.0);
        String json = gson.toJson(req);
        assertTrue(json.contains("\"kost_id\":100"));
        assertTrue(json.contains("\"campus_code\":\"UNRI\""));
        assertTrue(json.contains("\"transport_mode\":\"TRANS_METRO\""));
        assertTrue(json.contains("\"commute_days_per_month\":22"));
    }
}
