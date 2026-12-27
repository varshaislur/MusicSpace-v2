import { z } from 'zod'

const optional = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined)

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    PORT: z.coerce.number().int().default(4000),
    LOG_LEVEL: z.enum(['silent', 'debug', 'info', 'warn', 'error']).default('info'),
    DATABASE_URL: z.url(),
    SERVER_URL: z.url(),
    WEB_URL: z.url(),
    COOKIE_DOMAIN: optional,
    AUTH_SECRET: z.string().min(32, 'AUTH_SECRET needs at least 32 characters'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    YOUTUBE_API_KEY: optional,
    YOUTUBE_MODE: z.enum(['live', 'fake']).default('live'),
    SEARCHES_PER_SPACE: z.coerce.number().int().default(30),
    SEARCHES_PER_PERSON: z.coerce.number().int().default(5),
    SMTP_URL: optional,
    MAIL_FROM: z.string().default('MusicSpace <no-reply@localhost>'),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV !== 'production') return
    if (env.AUTH_SECRET.startsWith('development-only')) {
      context.addIssue({ code: 'custom', path: ['AUTH_SECRET'], message: 'Set a secret of your own in production' })
    }
  })

export type Config = z.infer<typeof schema> & { webOrigin: string }

/** Reads the settings once, at the start, and stops with a readable list if any are wrong. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  // Render terminates TLS before forwarding HTTP to the server. Better Auth
  // needs the public HTTPS URL for secure cookies and password reset links.
  const publicUrl = env.RENDER_EXTERNAL_URL
  const serverUrl = publicUrl?.startsWith('https://') && !env.SERVER_URL?.startsWith('https://')
    ? publicUrl
    : env.SERVER_URL
  const result = schema.safeParse({ ...env, SERVER_URL: serverUrl })
  if (!result.success) throw new Error(`These settings need fixing:\n${z.prettifyError(result.error)}`)
  const web = new URL(result.data.WEB_URL)
  const api = new URL(result.data.SERVER_URL)
  const domain = result.data.COOKIE_DOMAIN?.toLowerCase().replace(/^\./, '')
  // A browser rejects the entire cookie if Domain doesn't match the issuer.
  // Only enable sharing for an explicit common parent of both hosts.
  const shared = domain?.includes('.') && [web, api].every(
    ({ hostname }) => hostname === domain || hostname.endsWith(`.${domain}`),
  )
  return { ...result.data, COOKIE_DOMAIN: shared ? domain : undefined, webOrigin: web.origin }
}
