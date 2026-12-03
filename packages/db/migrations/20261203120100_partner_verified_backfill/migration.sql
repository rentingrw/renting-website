-- Approved rental partners already on the platform get the verified badge.
UPDATE car_owner_profiles AS cop
SET verified_at = COALESCE(cop.verified_at, NOW())
FROM company_partner_applications AS cpa
WHERE cpa.user_id = cop.user_id
  AND cpa.status = 'approved'
  AND cop.verified_at IS NULL;
