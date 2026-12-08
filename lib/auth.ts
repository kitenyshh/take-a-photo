import { cookies } from 'next/headers';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { db } from './db';

const COOKIE = 'photo_session';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const validToken = (s: string | undefined): s is string => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

export function passwordHash(p: string) {
    const salt = randomBytes(16).toString('hex');
    return salt + ':' + scryptSync(p, salt, 64).toString('hex');
}

export function verify(p: string, h: string): boolean {
    if (typeof p !== 'string' || p.length > 128 || typeof h !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(h)) return false;
    const [salt, key] = h.split(':');
    return timingSafeEqual(Buffer.from(key, 'hex'), scryptSync(p, salt, 64));
}

export async function user() {
    const t = (await cookies()).get(COOKIE)?.value;
    if (!validToken(t)) return null;
    const token = hash(t);
    const s = await db.session.findUnique({ where: { token }, include: { user: { include: { profile: true } } } });
    if (!s) return null;
    const now = new Date();
    if (s.expires <= now) {
        await db.session.deleteMany({ where: { token, expires: { lte: now } } });
        return null;
    }
    return s.user;
}

export async function login(id: string) {
    const c = await cookies();
    const previous = c.get(COOKIE)?.value;
    const t = randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 7 * 86400000);
    await db.$transaction(async tx => {
        if (validToken(previous)) await tx.session.deleteMany({ where: { token: hash(previous) } });
        await tx.session.create({ data: { token: hash(t), userId: id, expires } });
    });
    c.set(COOKIE, t, { httpOnly: true, sameSite: 'lax', secure: process.env.APP_ORIGIN?.startsWith('https:') ?? false, expires, path: '/' });
}

export async function logout() {
    const c = await cookies();
    const t = c.get(COOKIE)?.value;
    if (validToken(t)) await db.session.deleteMany({ where: { token: hash(t) } });
    c.delete(COOKIE);
}
