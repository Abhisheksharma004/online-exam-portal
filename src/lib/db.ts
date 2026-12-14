import mysql from "mysql2/promise";
import crypto from "node:crypto";

const dbConfig = {
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "exam_test_portal",
  connectTimeout: 5000, // 5s timeout prevents hanging on remote or unroutable hosts
};

// Global pool cache for Next.js hot-reloading
declare global {
  var _mysqlPool: mysql.Pool | undefined;
  var _mysqlInitPromises: Record<string, Promise<void> | undefined> | undefined;
  var _mysqlDbSchemaVersion: number | undefined;
  var _mysqlDbInitialized: boolean | undefined;
  var _mysqlCategoriesInitialized: boolean | undefined;
  var _mysqlMockTestsInitialized: boolean | undefined;
  var _mysqlQuestionsInitialized: boolean | undefined;
  var _mysqlEnrollmentsInitialized: boolean | undefined;
  var _mysqlAttemptsInitialized: boolean | undefined;
  var _mysqlRatingsInitialized: boolean | undefined;
  var _mysqlBookmarksInitialized: boolean | undefined;
  var _mysqlPasswordResetsInitialized: boolean | undefined;
  var _mysqlRegistrationOtpsInitialized: boolean | undefined;
  var _mysqlAdminPasswordResetsInitialized: boolean | undefined;
  var _mysqlAuditLogsInitialized: boolean | undefined;
}

const OTP_SECRET = process.env.OTP_SECRET || process.env.MYSQL_PASSWORD || "yet_student_otp_hmac_key";

export function hashOtp(email: string, otp: string): string {
  return crypto
    .createHmac("sha256", OTP_SECRET)
    .update(`${email.trim().toLowerCase()}:${otp.trim()}`)
    .digest("hex");
}

export function verifyOtp(email: string, otp: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const candidate = hashOtp(email, otp);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash === password) return true; // Plain fallback support

  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, "sha512").toString("hex");
  return hash === key;
}

export async function getPool(): Promise<mysql.Pool> {
  if (!global._mysqlPool) {
    global._mysqlPool = mysql.createPool({
      ...dbConfig,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });
  }
  return global._mysqlPool;
}

/**
 * Initializes the database, admin_users table, and seeds the required admin credentials.
 */
async function runSingleFlight(
  isDone: () => boolean,
  markDone: () => void,
  key: string,
  fn: () => Promise<void>
): Promise<void> {
  if (isDone()) return;
  if (!global._mysqlInitPromises) {
    global._mysqlInitPromises = {};
  }
  const existing = global._mysqlInitPromises[key];
  if (existing) {
    return existing;
  }

  const promise = fn()
    .then(() => {
      markDone();
    })
    .finally(() => {
      if (global._mysqlInitPromises) {
        delete global._mysqlInitPromises[key];
      }
    });

  global._mysqlInitPromises[key] = promise;
  return promise;
}

async function ensureColumnExists(
  pool: mysql.Pool,
  tableName: string,
  columnName: string,
  alterSql: string
): Promise<void> {
  try {
    const [cols] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
       LIMIT 1`,
      [tableName, columnName]
    );
    if (!cols || cols.length === 0) {
      await pool.query(alterSql);
    }
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    const errno =
      typeof err === "object" && err !== null && "errno" in err
        ? Number((err as { errno?: unknown }).errno)
        : 0;
    if (code === "ER_DUP_FIELDNAME" || errno === 1060) {
      return;
    }
    console.warn(`${tableName}.${columnName} migration notice:`, err);
  }
}

async function ensureAutoIncrementPrimaryKey(
  pool: mysql.Pool,
  tableName: string
): Promise<void> {
  try {
    const [cols] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT COLUMN_KEY, EXTRA
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'id'
       LIMIT 1`,
      [tableName]
    );
    if (!cols || cols.length === 0) return;

    const columnKey = String(cols[0].COLUMN_KEY || "").toUpperCase();
    const extra = String(cols[0].EXTRA || "").toLowerCase();
    const hasPrimaryKey = columnKey === "PRI";
    const hasAutoIncrement = extra.includes("auto_increment");

    if (hasPrimaryKey && hasAutoIncrement) return;

    if (!hasPrimaryKey) {
      await pool.query(
        `ALTER TABLE \`${tableName}\` MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT, ADD PRIMARY KEY (id)`
      );
    } else {
      await pool.query(
        `ALTER TABLE \`${tableName}\` MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT`
      );
    }
  } catch (err) {
    console.warn(`${tableName}.id auto_increment migration notice:`, err);
  }
}

const DB_SCHEMA_VERSION = 3;

export async function initDb(): Promise<void> {
  return runSingleFlight(
    () => global._mysqlDbSchemaVersion === DB_SCHEMA_VERSION,
    () => {
      global._mysqlDbSchemaVersion = DB_SCHEMA_VERSION;
      global._mysqlDbInitialized = true;
    },
    "initDb",
    async () => {

  // 1. Connect without database selected to ensure database exists
  const rootConn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
  });

  try {
    // Create database if not exists
    await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
  } finally {
    await rootConn.end();
  }

  // 2. Connect to the database pool and create table + seed user
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(191) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(100) NOT NULL DEFAULT 'Admin Controller',
      role VARCHAR(50) NOT NULL DEFAULT 'super_admin',
      data_scope VARCHAR(20) NOT NULL DEFAULT 'all',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      permissions_json TEXT NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS students (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(191) NOT NULL UNIQUE,
      phone VARCHAR(20) NOT NULL,
      target_exam VARCHAR(100) NOT NULL DEFAULT 'SSC CGL',
      password_hash VARCHAR(255) NOT NULL,
      pass_tier VARCHAR(50) NOT NULL DEFAULT 'Free Starter',
      preferred_language VARCHAR(20) NOT NULL DEFAULT 'English',
      is_profile_completed BOOLEAN DEFAULT FALSE,
      highest_qualification VARCHAR(100) DEFAULT NULL,
      stream_specialization VARCHAR(100) DEFAULT NULL,
      college_university VARCHAR(191) DEFAULT NULL,
      passing_year VARCHAR(10) DEFAULT NULL,
      score_percentage VARCHAR(20) DEFAULT NULL,
      address_line VARCHAR(255) DEFAULT NULL,
      city VARCHAR(100) DEFAULT NULL,
      state VARCHAR(100) DEFAULT NULL,
      pincode VARCHAR(10) DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // Migrate existing students table if created earlier without profile fields
  try {
    const [cols] = await pool.query<mysql.RowDataPacket[]>(
      "SHOW COLUMNS FROM students LIKE 'is_profile_completed'"
    );
    if (!cols || cols.length === 0) {
      await pool.query(`
        ALTER TABLE students
        ADD COLUMN is_profile_completed BOOLEAN DEFAULT FALSE,
        ADD COLUMN highest_qualification VARCHAR(100) DEFAULT NULL,
        ADD COLUMN stream_specialization VARCHAR(100) DEFAULT NULL,
        ADD COLUMN college_university VARCHAR(191) DEFAULT NULL,
        ADD COLUMN passing_year VARCHAR(10) DEFAULT NULL,
        ADD COLUMN score_percentage VARCHAR(20) DEFAULT NULL,
        ADD COLUMN address_line VARCHAR(255) DEFAULT NULL,
        ADD COLUMN city VARCHAR(100) DEFAULT NULL,
        ADD COLUMN state VARCHAR(100) DEFAULT NULL,
        ADD COLUMN pincode VARCHAR(10) DEFAULT NULL;
      `);
    }
  } catch (migErr) {
    console.warn("Student table column check/migration notice:", migErr);
  }

  await ensureColumnExists(
    pool,
    "students",
    "preferred_language",
    "ALTER TABLE students ADD COLUMN preferred_language VARCHAR(20) NOT NULL DEFAULT 'English' AFTER pass_tier"
  );

  await ensureColumnExists(
    pool,
    "admin_users",
    "data_scope",
    "ALTER TABLE admin_users ADD COLUMN data_scope VARCHAR(20) NOT NULL DEFAULT 'all' AFTER role"
  );
  await ensureColumnExists(
    pool,
    "admin_users",
    "is_active",
    "ALTER TABLE admin_users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE AFTER data_scope"
  );
  await ensureColumnExists(
    pool,
    "admin_users",
    "permissions_json",
    "ALTER TABLE admin_users ADD COLUMN permissions_json TEXT NULL DEFAULT NULL AFTER is_active"
  );

  // 3. Seed requested Admin User
  const defaultEmail = "jyotiinfotech.04@gmail.com";
  const defaultPassword = "Admin@2022";
  const defaultName = "Jyoti Infotech Admin";

  const [rows] = await pool.query<mysql.RowDataPacket[]>(
    "SELECT id, password_hash FROM admin_users WHERE email = ? LIMIT 1",
    [defaultEmail]
  );

  if (!rows || rows.length === 0) {
    const passwordHash = hashPassword(defaultPassword);
    await pool.query(
      "INSERT INTO admin_users (email, password_hash, name, role) VALUES (?, ?, ?, 'super_admin')",
      [defaultEmail, passwordHash, defaultName]
    );
  } else if (!rows[0].password_hash) {
    const updatedHash = hashPassword(defaultPassword);
    await pool.query(
      "UPDATE admin_users SET password_hash = ?, name = ? WHERE email = ?",
      [updatedHash, defaultName, defaultEmail]
    );
  }

  });
}

/**
 * Ensures the exam_categories table exists even across Next.js hot reloads.
 */
export async function ensureExamCategoriesTable(): Promise<void> {
  return runSingleFlight(
    () => Boolean(global._mysqlCategoriesInitialized),
    () => {
      global._mysqlCategoriesInitialized = true;
    },
    "ensureExamCategoriesTable",
    async () => {
      await initDb();
      const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS exam_categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      code VARCHAR(60) NOT NULL UNIQUE,
      target_exams VARCHAR(255) NOT NULL DEFAULT '',
      display_count VARCHAR(60) NOT NULL DEFAULT '0+ Tests',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INT NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await ensureColumnExists(
    pool,
    "exam_categories",
    "created_by",
    "ALTER TABLE exam_categories ADD COLUMN created_by INT NULL DEFAULT NULL AFTER is_active"
  );
  });
}

/**
 * Ensures mock_tests and mock_test_sections tables exist across hot reloads.
 */
export async function ensureMockTestsTables(): Promise<void> {
  return runSingleFlight(
    () => Boolean(global._mysqlMockTestsInitialized),
    () => {
      global._mysqlMockTestsInitialized = true;
    },
    "ensureMockTestsTables",
    async () => {
      await ensureExamCategoriesTable();
      const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_tests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      slug VARCHAR(120) NOT NULL UNIQUE,
      title VARCHAR(255) NOT NULL,
      category_code VARCHAR(60) NOT NULL,
      exam_name VARCHAR(120) NOT NULL,
      total_questions INT NOT NULL DEFAULT 0,
      total_duration_minutes INT NOT NULL DEFAULT 0,
      total_marks INT NOT NULL DEFAULT 100,
      negative_marking VARCHAR(60) NOT NULL DEFAULT '0.50 marks',
      is_free BOOLEAN NOT NULL DEFAULT TRUE,
      languages VARCHAR(120) NOT NULL DEFAULT 'English,Hindi',
      participants INT NOT NULL DEFAULT 0,
      rating DECIMAL(3,1) NOT NULL DEFAULT 5.0,
      tag VARCHAR(40) NOT NULL DEFAULT 'Live Now',
      created_by INT NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_test_sections (
      id INT AUTO_INCREMENT PRIMARY KEY,
      mock_test_id INT NOT NULL,
      sort_order INT NOT NULL DEFAULT 1,
      name VARCHAR(150) NOT NULL,
      questions INT NOT NULL DEFAULT 0,
      duration_minutes INT NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_mock_test_sections_test
        FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await ensureColumnExists(
    pool,
    "mock_tests",
    "created_by",
    "ALTER TABLE mock_tests ADD COLUMN created_by INT NULL DEFAULT NULL AFTER tag"
  );
  });
}

/**
 * Ensures mock_test_questions table exists across hot reloads.
 */
export async function ensureQuestionsTable(): Promise<void> {
  return runSingleFlight(
    () => Boolean(global._mysqlQuestionsInitialized),
    () => {
      global._mysqlQuestionsInitialized = true;
    },
    "ensureQuestionsTable",
    async () => {
      await ensureMockTestsTables();
      const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_test_questions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      mock_test_id INT NOT NULL,
      category_code VARCHAR(60) NOT NULL,
      section_name VARCHAR(150) NOT NULL,
      slot_index INT NOT NULL DEFAULT 0,
      question_text TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_option INT NOT NULL DEFAULT 0,
      marks DECIMAL(6,2) NOT NULL DEFAULT 1.00,
      negative_marks DECIMAL(6,2) NOT NULL DEFAULT 0.00,
      languages VARCHAR(120) NOT NULL DEFAULT 'English,Hindi',
      explanation TEXT DEFAULT NULL,
      created_by INT NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_questions_mock_test (mock_test_id),
      CONSTRAINT fk_mock_test_questions_test
        FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await ensureColumnExists(
    pool,
    "mock_test_questions",
    "explanation",
    "ALTER TABLE mock_test_questions ADD COLUMN explanation TEXT DEFAULT NULL AFTER languages"
  );
  await ensureColumnExists(
    pool,
    "mock_test_questions",
    "created_by",
    "ALTER TABLE mock_test_questions ADD COLUMN created_by INT NULL DEFAULT NULL AFTER explanation"
  );
  });
}

/**
 * Ensures mock_test_enrollments table exists across hot reloads.
 */
export async function ensureEnrollmentsTable(): Promise<void> {
  if (global._mysqlEnrollmentsInitialized) return;

  await ensureMockTestsTables();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_test_enrollments (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      mock_test_id INT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'enrolled',
      enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_student_mock_test (student_id, mock_test_id),
      INDEX idx_enroll_student (student_id),
      INDEX idx_enroll_mock_test (mock_test_id),
      CONSTRAINT fk_enroll_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_enroll_mock_test
        FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  global._mysqlEnrollmentsInitialized = true;
}

/**
 * Ensures mock_test_attempts table exists across hot reloads.
 */
export async function ensureAttemptsTable(): Promise<void> {
  if (global._mysqlAttemptsInitialized) return;

  await ensureQuestionsTable();
  await ensureEnrollmentsTable();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_test_attempts (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      mock_test_id INT NOT NULL,
      score DECIMAL(8,2) NOT NULL DEFAULT 0.00,
      total_marks INT NOT NULL DEFAULT 100,
      correct_count INT NOT NULL DEFAULT 0,
      incorrect_count INT NOT NULL DEFAULT 0,
      unattempted_count INT NOT NULL DEFAULT 0,
      accuracy DECIMAL(5,2) NOT NULL DEFAULT 0.00,
      time_spent_seconds INT NOT NULL DEFAULT 0,
      answers_json LONGTEXT NOT NULL,
      subject_breakdown_json TEXT NOT NULL,
      submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_attempt_student (student_id),
      INDEX idx_attempt_mock_test (mock_test_id),
      CONSTRAINT fk_attempt_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_attempt_mock_test
        FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  global._mysqlAttemptsInitialized = true;
}

/**
 * Ensures mock_test_ratings table exists across hot reloads.
 */
export async function ensureRatingsTable(): Promise<void> {
  if (global._mysqlRatingsInitialized) return;

  await ensureMockTestsTables();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mock_test_ratings (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      mock_test_id INT NOT NULL,
      rating TINYINT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_student_rating (student_id, mock_test_id),
      CONSTRAINT fk_rating_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_rating_mock_test
        FOREIGN KEY (mock_test_id) REFERENCES mock_tests(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  global._mysqlRatingsInitialized = true;
}

/**
 * Ensures student_bookmarks table exists across hot reloads.
 */
export async function ensureBookmarksTable(): Promise<void> {
  if (global._mysqlBookmarksInitialized) return;

  await ensureQuestionsTable();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS student_bookmarks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      question_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_student_bookmark (student_id, question_id),
      INDEX idx_bookmark_student (student_id),
      CONSTRAINT fk_bookmark_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE CASCADE,
      CONSTRAINT fk_bookmark_question
        FOREIGN KEY (question_id) REFERENCES mock_test_questions(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  global._mysqlBookmarksInitialized = true;
}

/**
 * Ensures student_registration_otps table exists across hot reloads.
 */
export async function ensureStudentRegistrationOtpsTable(): Promise<void> {
  return runSingleFlight(
    () => Boolean(global._mysqlRegistrationOtpsInitialized),
    () => {
      global._mysqlRegistrationOtpsInitialized = true;
    },
    "ensureStudentRegistrationOtpsTable",
    async () => {
      await initDb();
      const pool = await getPool();

      await pool.query(`
        CREATE TABLE IF NOT EXISTS student_registration_otps (
          id INT AUTO_INCREMENT PRIMARY KEY,
          email VARCHAR(191) NOT NULL,
          otp_hash VARCHAR(255) NOT NULL,
          expires_at DATETIME NOT NULL,
          attempts INT NOT NULL DEFAULT 0,
          used_at DATETIME DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_reg_otp_email (email)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await ensureAutoIncrementPrimaryKey(pool, "student_registration_otps");
    }
  );
}

/**
 * Ensures student_password_resets table exists across hot reloads.
 */
export async function ensurePasswordResetsTable(): Promise<void> {
  if (global._mysqlPasswordResetsInitialized) return;

  await initDb();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS student_password_resets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      student_id INT NOT NULL,
      email VARCHAR(191) NOT NULL,
      otp_hash VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      used_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_reset_email (email),
      INDEX idx_reset_student (student_id),
      CONSTRAINT fk_reset_student
        FOREIGN KEY (student_id) REFERENCES students(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  global._mysqlPasswordResetsInitialized = true;
}

/**
 * Ensures admin_password_resets table exists across hot reloads.
 */
export async function ensureAdminPasswordResetsTable(): Promise<void> {
  if (global._mysqlAdminPasswordResetsInitialized) return;

  await initDb();
  const pool = await getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS admin_password_resets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      admin_id INT NOT NULL,
      email VARCHAR(191) NOT NULL,
      otp_hash VARCHAR(255) NOT NULL,
      expires_at DATETIME NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      used_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_admin_reset_email (email),
      INDEX idx_admin_reset_id (admin_id),
      CONSTRAINT fk_admin_reset_user
        FOREIGN KEY (admin_id) REFERENCES admin_users(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await ensureAutoIncrementPrimaryKey(pool, "admin_password_resets");

  global._mysqlAdminPasswordResetsInitialized = true;
}

/**
 * Ensures admin_audit_logs table exists across hot reloads.
 */
export async function ensureAuditLogsTable(): Promise<void> {
  return runSingleFlight(
    () => Boolean(global._mysqlAuditLogsInitialized),
    () => {
      global._mysqlAuditLogsInitialized = true;
    },
    "ensureAuditLogsTable",
    async () => {
      await initDb();
      const pool = await getPool();

      await pool.query(`
        CREATE TABLE IF NOT EXISTS admin_audit_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          admin_id INT NULL DEFAULT NULL,
          admin_name VARCHAR(120) NOT NULL,
          admin_email VARCHAR(191) NOT NULL,
          admin_role VARCHAR(50) NOT NULL,
          action VARCHAR(60) NOT NULL,
          entity_type VARCHAR(60) NOT NULL,
          entity_id VARCHAR(60) NULL DEFAULT NULL,
          details TEXT NULL DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_audit_admin (admin_id),
          INDEX idx_audit_created (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);

      await ensureAutoIncrementPrimaryKey(pool, "admin_audit_logs");
    }
  );
}
