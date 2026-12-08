-- This is an empty migration.
ALTER TABLE trips
  ADD CONSTRAINT trips_dates_check CHECK (end_date >= start_date),
  ADD CONSTRAINT trips_budget_check CHECK (budget_min >= 0 AND budget_min <= budget_max),
  ADD CONSTRAINT trips_companions_check CHECK (max_companions BETWEEN 1 AND 10);