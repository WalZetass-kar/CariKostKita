-- Feature D: additive verified-stay provenance and review sub-ratings.
-- Existing review RPC and v1 columns remain unchanged.

DO $$
BEGIN
    IF to_regprocedure('public.current_app_user_id()') IS NULL THEN
        EXECUTE $fn$
            CREATE FUNCTION public.current_app_user_id()
            RETURNS BIGINT
            LANGUAGE sql
            STABLE
            AS $inner$
                SELECT COALESCE(
                    NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'app_user_id', '')::bigint,
                    CASE
                        WHEN NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '') ~ '^[0-9]+$'
                        THEN (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::bigint
                        ELSE NULL
                    END
                );
            $inner$;
        $fn$;
    END IF;
END;
$$;

ALTER TABLE public.reviews
    ADD COLUMN IF NOT EXISTS tenant_id BIGINT NULL REFERENCES public.tenants(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_verified_stay BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS cleanliness_rating SMALLINT NULL,
    ADD COLUMN IF NOT EXISTS safety_rating SMALLINT NULL,
    ADD COLUMN IF NOT EXISTS accuracy_rating SMALLINT NULL,
    ADD COLUMN IF NOT EXISTS owner_response_rating SMALLINT NULL;

-- Sub-ratings are optional, but when present must be 1..5.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.reviews'::regclass AND conname = 'reviews_cleanliness_rating_range') THEN
        ALTER TABLE public.reviews ADD CONSTRAINT reviews_cleanliness_rating_range CHECK (cleanliness_rating IS NULL OR cleanliness_rating BETWEEN 1 AND 5);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.reviews'::regclass AND conname = 'reviews_safety_rating_range') THEN
        ALTER TABLE public.reviews ADD CONSTRAINT reviews_safety_rating_range CHECK (safety_rating IS NULL OR safety_rating BETWEEN 1 AND 5);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.reviews'::regclass AND conname = 'reviews_accuracy_rating_range') THEN
        ALTER TABLE public.reviews ADD CONSTRAINT reviews_accuracy_rating_range CHECK (accuracy_rating IS NULL OR accuracy_rating BETWEEN 1 AND 5);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.reviews'::regclass AND conname = 'reviews_owner_response_rating_range') THEN
        ALTER TABLE public.reviews ADD CONSTRAINT reviews_owner_response_rating_range CHECK (owner_response_rating IS NULL OR owner_response_rating BETWEEN 1 AND 5);
    END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_reviews_verified_stay_kost
    ON public.reviews (kost_id, created_at DESC)
    WHERE is_verified_stay = TRUE;

GRANT SELECT (is_verified_stay, cleanliness_rating, safety_rating, accuracy_rating, owner_response_rating)
    ON TABLE public.reviews TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_verified_stay_review(
    p_kost_id BIGINT,
    p_rating SMALLINT,
    p_komentar TEXT DEFAULT NULL,
    p_cleanliness_rating SMALLINT DEFAULT NULL,
    p_safety_rating SMALLINT DEFAULT NULL,
    p_accuracy_rating SMALLINT DEFAULT NULL,
    p_owner_response_rating SMALLINT DEFAULT NULL
)
RETURNS TABLE (
    id BIGINT, kost_id BIGINT, nama_user TEXT, rating SMALLINT, komentar TEXT,
    created_at TIMESTAMPTZ, is_verified_stay BOOLEAN, cleanliness_rating SMALLINT,
    safety_rating SMALLINT, accuracy_rating SMALLINT, owner_response_rating SMALLINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    app_user_id BIGINT := public.current_app_user_id();
    reviewer_name TEXT;
    verified_tenant_id BIGINT;
    clean_comment TEXT := NULLIF(btrim(p_komentar), '');
BEGIN
    IF app_user_id IS NULL THEN
        RAISE EXCEPTION 'linked active user required' USING ERRCODE = '42501';
    END IF;
    IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5
       OR p_cleanliness_rating IS NOT NULL AND p_cleanliness_rating NOT BETWEEN 1 AND 5
       OR p_safety_rating IS NOT NULL AND p_safety_rating NOT BETWEEN 1 AND 5
       OR p_accuracy_rating IS NOT NULL AND p_accuracy_rating NOT BETWEEN 1 AND 5
       OR p_owner_response_rating IS NOT NULL AND p_owner_response_rating NOT BETWEEN 1 AND 5 THEN
        RAISE EXCEPTION 'all ratings must be between 1 and 5' USING ERRCODE = '22023';
    END IF;
    IF clean_comment IS NOT NULL AND char_length(clean_comment) > 1000 THEN
        RAISE EXCEPTION 'review comment is too long' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.kosts AS kost
        WHERE kost.id = p_kost_id AND kost.verification_status::text = 'APPROVED'
          AND COALESCE(kost.status::text, '') <> 'TIDAK_AKTIF'
    ) THEN
        RAISE EXCEPTION 'kost not found or unavailable' USING ERRCODE = 'P0002';
    END IF;

    SELECT invoice.tenant_id INTO verified_tenant_id
    FROM public.bookings AS booking
    LEFT JOIN public.invoices AS invoice
      ON invoice.booking_id = booking.id AND invoice.status::text = 'LUNAS'
    WHERE booking.kost_id = p_kost_id
      AND booking.pencari_id = app_user_id
      AND booking.status::text IN ('LUNAS', 'SELESAI')
    ORDER BY invoice.verified_at DESC NULLS LAST, booking.updated_at DESC NULLS LAST
    LIMIT 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'a paid verified stay is required to review this kost' USING ERRCODE = '42501';
    END IF;

    SELECT app_user.name INTO reviewer_name FROM public.users AS app_user WHERE app_user.id = app_user_id;
    reviewer_name := COALESCE(NULLIF(btrim(reviewer_name), ''), 'Penghuni Terverifikasi');

    RETURN QUERY
    INSERT INTO public.reviews AS review (
        kost_id, user_id, nama_user, rating, komentar, tenant_id, is_verified_stay,
        cleanliness_rating, safety_rating, accuracy_rating, owner_response_rating
    ) VALUES (
        p_kost_id, app_user_id, reviewer_name, p_rating, clean_comment, verified_tenant_id, TRUE,
        p_cleanliness_rating, p_safety_rating, p_accuracy_rating, p_owner_response_rating
    ) ON CONFLICT (kost_id, user_id) DO UPDATE SET
        nama_user = EXCLUDED.nama_user, rating = EXCLUDED.rating, komentar = EXCLUDED.komentar,
        tenant_id = EXCLUDED.tenant_id, is_verified_stay = TRUE,
        cleanliness_rating = EXCLUDED.cleanliness_rating, safety_rating = EXCLUDED.safety_rating,
        accuracy_rating = EXCLUDED.accuracy_rating, owner_response_rating = EXCLUDED.owner_response_rating,
        updated_at = now()
    RETURNING review.id, review.kost_id, review.nama_user, review.rating, review.komentar,
              review.created_at, review.is_verified_stay, review.cleanliness_rating,
              review.safety_rating, review.accuracy_rating, review.owner_response_rating;

    UPDATE public.kosts
    SET rating_avg = COALESCE((SELECT round(avg(r.rating)::numeric, 2) FROM public.reviews AS r WHERE r.kost_id = p_kost_id), 0),
        rating_count = (SELECT count(*) FROM public.reviews AS r WHERE r.kost_id = p_kost_id)
    WHERE public.kosts.id = p_kost_id;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_verified_stay_review(BIGINT, SMALLINT, TEXT, SMALLINT, SMALLINT, SMALLINT, SMALLINT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_stay_review(BIGINT, SMALLINT, TEXT, SMALLINT, SMALLINT, SMALLINT, SMALLINT) TO authenticated;
