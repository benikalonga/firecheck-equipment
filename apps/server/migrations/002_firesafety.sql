-- Fire safety equipment. Locations are codes (building / floor / point), never street addresses.

CREATE TABLE IF NOT EXISTS assets (
  code VARCHAR(32) NOT NULL PRIMARY KEY,
  site VARCHAR(32) NOT NULL,
  location VARCHAR(40) NOT NULL,
  type VARCHAR(16) NOT NULL,
  size VARCHAR(12) NOT NULL,
  manufactured DATE NOT NULL,
  last_check DATE NULL,
  last_service DATE NULL,
  last_test DATE NULL,
  out_of_service TINYINT(1) NOT NULL DEFAULT 0,
  retired VARCHAR(24) NULL,
  KEY idx_asset_site (site, location)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS checks (
  id CHAR(36) NOT NULL PRIMARY KEY,
  asset VARCHAR(32) NOT NULL,
  checked_on DATE NOT NULL,
  result ENUM('PASS', 'FAIL') NOT NULL,
  answers JSON NOT NULL,
  note VARCHAR(200) NULL,
  inspector VARCHAR(64) NOT NULL,
  KEY idx_check_asset (asset, checked_on),
  CONSTRAINT fk_check_asset FOREIGN KEY (asset) REFERENCES assets (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS defects (
  id CHAR(36) NOT NULL PRIMARY KEY,
  asset VARCHAR(32) NOT NULL,
  check_id CHAR(36) NOT NULL,
  item VARCHAR(16) NOT NULL,
  critical TINYINT(1) NOT NULL,
  status ENUM('OPEN', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
  raised_on DATE NOT NULL,
  resolved_on DATE NULL,
  action VARCHAR(12) NULL,
  resolved_by VARCHAR(64) NULL,
  KEY idx_defect_asset (asset, status),
  CONSTRAINT fk_defect_check FOREIGN KEY (check_id) REFERENCES checks (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  asset VARCHAR(32) NOT NULL,
  kind ENUM('ANNUAL', 'PRESSURE_TEST') NOT NULL,
  done_on DATE NOT NULL,
  technician VARCHAR(64) NOT NULL,
  PRIMARY KEY (asset, kind, done_on),
  CONSTRAINT fk_service_asset FOREIGN KEY (asset) REFERENCES assets (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
