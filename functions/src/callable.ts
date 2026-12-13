/**
 * The shape every app-facing callable handler reads: the verified token,
 * if any, and the request's data. Each handler names its own alias, so a
 * unit borrows no other unit's type.
 */
export interface CallableRequest {
  auth?: {
    uid: string
    token: { email?: string; auth_time?: number }
  }
  data: unknown
}
