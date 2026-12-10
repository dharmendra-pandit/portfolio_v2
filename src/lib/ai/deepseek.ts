// DeepSeek settings shared by the visitor chat (/api/chat) and the résumé parser (/api/admin/parse).

export const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions'
export const DEEPSEEK_MODEL = 'deepseek-flash'

export const deepseekConfigured = () => Boolean(process.env.DEEPSEEK_API_KEY)
