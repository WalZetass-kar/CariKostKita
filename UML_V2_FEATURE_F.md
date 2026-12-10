# UML v2.0 - Feature F: Survey Slots and QR Check-In

## Scope and compatibility

This design covers Feature F only: owner-managed survey slots, conflict-free
reservation, a QR ticket after owner confirmation, and owner check-in. It does
not alter reviews, payments, contracts, roommate features, or legacy survey
behaviour. Existing clients may continue to submit `jadwal` without `slot_id`.

New columns on `survey_requests` are nullable. Existing responses retain all
v1 fields; Feature F fields are additive.

## Actors and use cases

```mermaid
flowchart LR
  Owner[Owner] --> Create[Create or manage survey slots]
  Seeker[Seeker] --> Browse[Browse available slots]
  Seeker --> Reserve[Reserve one slot]
  Owner --> Confirm[Confirm survey and issue QR ticket]
  Seeker --> Present[Present QR ticket]
  Owner --> CheckIn[Validate QR and check in]
  Reserve --> Survey[(survey_requests)]
  Create --> Slots[(owner_survey_slots)]
  Confirm --> Survey
  CheckIn --> Survey
```

## Activity flow

```mermaid
flowchart TD
  A[Owner creates active future slot] --> B[Seeker chooses slot]
  B --> C{Slot still available?}
  C -- No --> D[Return 409; seeker selects another slot]
  C -- Yes --> E[Create MENUNGGU survey with slot_id and slot start time]
  E --> F[Owner confirms]
  F --> G[Create random QR token and set DIKONFIRMASI]
  G --> H[Seeker displays QR ticket]
  H --> I[Owner submits token]
  I --> J{Confirmed, owned, and not checked in?}
  J -- No --> K[Return validation error]
  J -- Yes --> L[Set checked_in_at]
```

## Sequence diagram

```mermaid
sequenceDiagram
  participant O as Owner client
  participant S as Seeker client
  participant API as FastAPI
  participant DB as PostgreSQL
  O->>API: POST /surveys/slots
  API->>DB: Insert owner slot using authenticated owner ID
  S->>API: GET /surveys/slots?kost_id=...
  API->>DB: Read active future slots
  S->>API: POST /surveys {kost_id, slot_id, catatan}
  API->>DB: Validate slot and insert survey
  O->>API: PATCH /surveys/{id} {status: DIKONFIRMASI}
  API->>DB: Update status and persist QR token
  S->>API: GET /surveys
  API-->>S: Confirmed survey with QR token
  O->>API: POST /surveys/check-in {qr_token}
  API->>DB: Verify ownership and atomically set checked_in_at
```

## Domain model and ERD

```mermaid
classDiagram
  class OwnerSurveySlot {
    bigint id
    bigint owner_id
    bigint kost_id
    timestamptz starts_at
    timestamptz ends_at
    boolean is_active
  }
  class SurveyRequest {
    bigint id
    bigint kost_id
    bigint owner_id
    bigint pencari_id
    timestamptz jadwal
    bigint slot_id nullable
    text qr_token nullable
    timestamptz qr_issued_at nullable
    timestamptz checked_in_at nullable
    text status
  }
  OwnerSurveySlot "1" <-- "0..1" SurveyRequest : reserves
```

```mermaid
erDiagram
  USERS ||--o{ OWNER_SURVEY_SLOTS : owns
  KOSTS ||--o{ OWNER_SURVEY_SLOTS : provides
  OWNER_SURVEY_SLOTS ||--o| SURVEY_REQUESTS : reserved_by
  USERS ||--o{ SURVEY_REQUESTS : owner
  USERS ||--o{ SURVEY_REQUESTS : seeker
  KOSTS ||--o{ SURVEY_REQUESTS : receives
```

## Rules

1. Identities and ownership always come from the authenticated context.
2. Only a verified owner of the selected kost can create, change, or deactivate
   its slots, and only future slots are reservable.
3. One active survey may reserve one slot. A database partial unique index is
   the final guard against concurrent double booking.
4. A QR token is generated only when the owner confirms a slot-backed survey.
   It is opaque, random, and never accepted from a client as a stored value.
5. Only the survey owner can check in a confirmed survey; a token can be used
   once. Check-in does not change the existing survey status.
