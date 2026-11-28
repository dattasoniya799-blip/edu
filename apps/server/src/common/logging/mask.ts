/** 日志脱敏(宪法 §7:手机号、API Key、签名直链、一次性上传令牌与连接串凭据不得明文出现在日志) */
const URI_CRED_RE = /(postgresql|postgres|redis|rediss):\/\/([^:@\s]*):([^@\s]+)@/gi;
const API_KEY_RE = /sk-[A-Za-z0-9_-]{8,}/g;
const SIG_QUERY_RE = /sig=[0-9a-fA-F]{16,}/g;
const LOCAL_UPLOAD_RE = /\/uploads\/local\/[0-9a-fA-F]{24,}/g;
const LOCAL_RESOURCE_RE = /\/resources\/local\/[0-9a-fA-F]{24,}/g;
const PHONE_RE = /(?<!\d)(1[3-9]\d)(\d{4})(\d{4})(?!\d)/g;

export function maskSensitive(text: string): string {
  return text
    .replace(URI_CRED_RE, '$1://$2:****@')
    .replace(API_KEY_RE, 'sk-****')
    .replace(SIG_QUERY_RE, 'sig=****')
    .replace(LOCAL_UPLOAD_RE, '/uploads/local/****')
    .replace(LOCAL_RESOURCE_RE, '/resources/local/****')
    .replace(PHONE_RE, '$1****$3');
}

/** 深度脱敏对象中的字符串值(用于审计 detail 等结构化数据) */
export function maskDeep<T>(value: T): T {
  if (typeof value === 'string') return maskSensitive(value) as unknown as T;
  if (Array.isArray(value)) return value.map(maskDeep) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = maskDeep(v);
    return out as unknown as T;
  }
  return value;
}
