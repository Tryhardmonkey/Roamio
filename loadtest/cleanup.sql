DELETE FROM trips WHERE title LIKE 'Load test %' OR title LIKE 'Bench seeker %';
ANALYZE trips;