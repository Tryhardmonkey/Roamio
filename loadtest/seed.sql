DELETE FROM trips WHERE title LIKE 'Load test %' OR title LIKE 'Bench seeker %';

INSERT INTO trips (id, owner_id, title, destination_name, destination, start_date, end_date,
                   budget_min, budget_max, max_companions, pace, updated_at)
SELECT gen_random_uuid(),
       (SELECT id FROM users WHERE email = 'test@example.com'),
       'Load test ' || s.g, 'Europe',
       ST_SetSRID(ST_MakePoint(s.lng, s.lat), 4326)::geography,
       s.d, s.d + s.len,
       s.b, s.b + 200 + s.extra,
       s.companions, 'BALANCED'::"TravelPace", now()
FROM (
  -- Volatile functions in this select list are evaluated once per generated row.
  SELECT g,
         -10 + random() * 40 AS lng,
         35 + random() * 25 AS lat,
         date '2027-01-01' + (random() * 300)::int AS d,
         3 + (random() * 18)::int AS len,
         (random() * 800)::int AS b,
         (random() * 1500)::int AS extra,
         1 + (random() * 9)::int AS companions
  FROM generate_series(1, 20000) g
) s;

WITH cities(idx, name, lng, lat) AS (
  VALUES (0, 'Paris', 2.3522, 48.8566), (1, 'Berlin', 13.405, 52.52),
         (2, 'Madrid', -3.7038, 40.4168), (3, 'Rome', 12.4964, 41.9028),
         (4, 'Vienna', 16.3738, 48.2082), (5, 'Prague', 14.4378, 50.0755),
         (6, 'Amsterdam', 4.9041, 52.3676), (7, 'Warsaw', 21.0122, 52.2297),
         (8, 'Budapest', 19.0402, 47.4979), (9, 'Athens', 23.7275, 37.9838)
)
INSERT INTO trips (id, owner_id, title, destination_name, destination, start_date, end_date,
                   budget_min, budget_max, max_companions, pace, updated_at)
SELECT gen_random_uuid(),
       (SELECT id FROM users WHERE email = 'second@example.com'),
       'Bench seeker ' || g, c.name,
       ST_SetSRID(ST_MakePoint(c.lng, c.lat), 4326)::geography,
       date '2027-01-05' + g * 5, date '2027-01-05' + g * 5 + 10,
       300, 1500, 3, 'BALANCED'::"TravelPace", now()
FROM generate_series(0, 49) g
JOIN cities c ON c.idx = g % 10;

ANALYZE trips;