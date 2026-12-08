import type { Prisma } from '@prisma/client';

type BookingState = { status: string; expires: Date; slot: { start: Date; archivedAt: Date | null } };
export const PAYMENT_WINDOW_MS = 15 * 60 * 1000;
export function paymentDeadline(b: BookingState): Date {
    return new Date(Math.min(+b.expires, +b.slot.start));
}
export function effectiveStatus(b: BookingState, now: Date): string {
    return b.status === 'PENDING' && (b.slot.archivedAt !== null || +paymentDeadline(b) <= +now) ? 'EXPIRED' : b.status;
}
export function canCancel(b: BookingState, now: Date): boolean {
    return ['PENDING', 'CONFIRMED'].includes(effectiveStatus(b, now));
}
export function activeBookingWhere(now: Date): Prisma.BookingWhereInput {
    return { OR: [{ status: 'CONFIRMED' }, { status: 'PENDING', expires: { gt: now }, slot: { start: { gt: now }, archivedAt: null } }] };
}
