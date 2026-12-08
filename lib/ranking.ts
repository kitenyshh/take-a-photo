export const weights = [0.35, 0.10, 0.20, 0.20, 0.15] as const;
export const trust = 10;
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export function bayesian(r: number | null, v: number, c: number) {
    return (v * (r ?? c) + trust * c) / (v + trust);
}
export function hot(start: Date, now: Date) {
    const hours = (+start - +now) / 3600000;
    return hours > 0 && hours < 48;
}
export function fits(slot: {start: Date; end: Date}, minutes: number) {
    return +slot.end - +slot.start >= minutes * 60000;
}
export function score(input: {average: number | null; count: number; prior: number; styleMatch: boolean; price: number; budget: number | null; next: Date | null; now: Date}) {
    const {average, count, prior, styleMatch, price, budget, next, now} = input;
    const parts = [clamp(bayesian(average, count, prior) / 5), clamp(Math.log1p(count) / Math.log1p(30)), Number(styleMatch), budget === null ? 1 : clamp(1 - price / budget), next ? clamp(1 - (+next - +now) / (30 * 86400000)) : 0];
    return parts.reduce((sum, part, i) => sum + part * weights[i], 0);
}
