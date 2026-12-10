# UML v2.0 - Feature D: Verified Stay Review and Owner Trust Score

## Scope and compatibility

Feature D adds verified-stay provenance and optional sub-ratings to existing
reviews. It does not change a v1 review path, HTTP method, or required response
field. Server-side data from `bookings`, `invoices`, and `tenants` determines
whether a review is verified; clients never submit `tenant_id` or verification
flags.

## Use case and activity flow

```mermaid
flowchart LR
  Seeker[Authenticated seeker] --> Submit[Submit rating, comment, optional sub-ratings]
  Submit --> Verify{Server finds a paid booking / tenant?}
  Verify -- No --> Reject[Reject as not eligible]
  Verify -- Yes --> Save[Upsert verified-stay review]
  Save --> Aggregate[Recalculate owner trust score]
  Aggregate --> Display[Show verified badge and owner trust score]
  Owner[Owner] --> Display
  Public[Public visitor] --> Display
```

```mermaid
sequenceDiagram
  participant C as Web / Android
  participant API as FastAPI
  participant DB as PostgreSQL RPC
  C->>API: PUT /reviews/{kost_id}
  API->>DB: submit_verified_stay_review(...)
  DB->>DB: derive caller, paid booking, invoice tenant
  DB->>DB: upsert review; set is_verified_stay=true
  DB->>DB: refresh rating + owner trust summary
  DB-->>API: safe public review projection
  API-->>C: review + verified badge / trust fields
```

## Class and ERD

```mermaid
classDiagram
  class Review {
    bigint id
    bigint kost_id
    bigint user_id
    bigint tenant_id nullable
    boolean is_verified_stay
    smallint rating
    smallint cleanliness_rating nullable
    smallint safety_rating nullable
    smallint accuracy_rating nullable
    smallint owner_response_rating nullable
  }
  class Booking { bigint id; bigint pencari_id; bigint kost_id; text status }
  class Invoice { bigint id; bigint booking_id; bigint tenant_id; text status }
  class Tenant { bigint id; bigint kost_id }
  Booking --> Invoice
  Invoice --> Tenant
  Review --> Tenant : verified provenance
```

```mermaid
erDiagram
  KOSTS ||--o{ BOOKINGS : receives
  USERS ||--o{ BOOKINGS : creates
  BOOKINGS ||--o{ INVOICES : billed_by
  INVOICES }o--|| TENANTS : activates
  TENANTS ||--o{ REVIEWS : verifies
  KOSTS ||--o{ REVIEWS : reviewed
```

## Trust score rules

- A review is verified only when the authenticated reviewer has a `LUNAS`
  booking for the same kost. If an invoice links it to a tenant, that tenant is
  recorded as provenance.
- Score is based only on verified-stay reviews for all kost owned by one owner:
  `70%` average overall rating plus `30%` average available sub-ratings,
  normalized to `0-100` and rounded. No review means no score/badge.
- Public output exposes badge and aggregate only, never `user_id`, `tenant_id`,
  booking IDs, or invoice IDs.
