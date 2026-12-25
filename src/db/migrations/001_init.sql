CREATE TABLE users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(254) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role          VARCHAR(10)  NOT NULL DEFAULT 'peserta' CHECK (role IN ('admin', 'peserta')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE categories (
  id   INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name VARCHAR(50) NOT NULL
);
CREATE UNIQUE INDEX categories_name_unique ON categories (lower(name));

CREATE TABLE events (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  event_date  TIMESTAMPTZ  NOT NULL,
  location    VARCHAR(200) NOT NULL,
  quota       INTEGER      NOT NULL CHECK (quota > 0),
  category_id INTEGER      NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  description VARCHAR(2000) NOT NULL,
  created_by  INTEGER      REFERENCES users (id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX events_date_idx ON events (event_date);
CREATE INDEX events_category_idx ON events (category_id);

CREATE TABLE registrations (
  id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id            INTEGER      NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  user_id             INTEGER      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  participant_name    VARCHAR(100) NOT NULL,
  participant_address VARCHAR(300) NOT NULL,
  participant_phone   VARCHAR(20)  NOT NULL,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX registrations_user_idx ON registrations (user_id);
