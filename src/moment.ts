import { moment as untyped } from 'obsidian';

/**
 * The part of Moment.js that the plugin uses. Obsidian takes the types from the `moment` package, which the
 * community scan cannot resolve.
 */
export interface Day {
    format(format: string): string;
    isValid(): boolean;
    toDate(): Date;
    add(amount: number, unit: string): Day;
    subtract(amount: number, unit: string): Day;
    clone(): Day;
    date(): number;
    day(): number;
    daysInMonth(): number;
    month(): number;
    valueOf(): number;
}

export const moment = untyped as unknown as (input?: string, format?: string, strict?: boolean) => Day;
