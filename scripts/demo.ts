process.env.USE_STATIC_FALLBACK = 'true';
process.env.NODE_ENV = 'production';
void import('../server/index');
