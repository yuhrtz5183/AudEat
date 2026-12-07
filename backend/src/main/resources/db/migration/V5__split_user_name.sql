ALTER TABLE users ADD COLUMN first_name VARCHAR(50);
ALTER TABLE users ADD COLUMN last_name VARCHAR(50);

-- Existing accounts stored one name. The first word becomes the first name.
UPDATE users
SET first_name = LEFT(
      CASE
        WHEN POSITION(' ' IN name) = 0 THEN name
        ELSE SUBSTRING(name FROM 1 FOR POSITION(' ' IN name) - 1)
      END,
      50),
    last_name = LEFT(
      CASE
        WHEN POSITION(' ' IN name) = 0 THEN ''
        ELSE SUBSTRING(name FROM POSITION(' ' IN name) + 1)
      END,
      50);

ALTER TABLE users ALTER COLUMN first_name SET NOT NULL;
ALTER TABLE users ALTER COLUMN last_name SET NOT NULL;
ALTER TABLE users DROP COLUMN name;
