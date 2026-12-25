// Konfigurasi khusus pengujian. Nilai DB_HOST/USER/PASSWORD tetap diambil dari .env.
process.env.NODE_ENV = 'test';
process.env.BCRYPT_ROUNDS = '4';
process.env.RATE_MAX_GLOBAL = '100000';
process.env.RATE_MAX_AUTH = '1000';
process.env.RATE_MAX_AI = '1000';
process.env.COOKIE_SECURE = 'false';
process.env.TRUST_PROXY = '0';
process.env.APP_TIMEZONE = 'Asia/Jakarta';
// Test tidak boleh memanggil Gemini sungguhan walaupun .env berisi API key.
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = 'model-uji';
process.env.GEMINI_BASE_URL = 'http://gemini.test/v1beta';
process.env.GEMINI_DAILY_LIMIT = '500';
process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-only-for-automated-testing';
process.env.GATEWAY_SECRET = 'test-gateway-secret-only-for-automated-testing';
