import { JsonApiError } from "@jsonapi-serde/client";

export const apiUrl = (path: string): URL => new URL(path, import.meta.env.VITE_APP_API_ENDPOINT);

export const getErrorMessage = (error: unknown): string => {
    if (!(error instanceof JsonApiError)) {
        return "An unknown error occurred";
    }

    const jsonApiError = error.errors[0];
    return jsonApiError.detail ?? jsonApiError.title ?? "An unknown error occurred";
};

type TemporalType =
    | Temporal.PlainDate
    | Temporal.PlainTime
    | Temporal.PlainDateTime
    | Temporal.ZonedDateTime
    | Temporal.PlainMonthDay
    | Temporal.PlainYearMonth
    | Temporal.Instant
    | Temporal.Duration;

const isTemporal = (object: unknown): object is TemporalType => {
    return (
        object instanceof Temporal.PlainDate ||
        object instanceof Temporal.PlainTime ||
        object instanceof Temporal.PlainDateTime ||
        object instanceof Temporal.ZonedDateTime ||
        object instanceof Temporal.PlainMonthDay ||
        object instanceof Temporal.PlainYearMonth ||
        object instanceof Temporal.Instant ||
        object instanceof Temporal.Duration
    );
};

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: low-level complexity
const isTemporalEqual = (oldData: TemporalType, newData: TemporalType): boolean => {
    if (oldData instanceof Temporal.PlainDate && newData instanceof Temporal.PlainDate) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.PlainTime && newData instanceof Temporal.PlainTime) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.PlainDateTime && newData instanceof Temporal.PlainDateTime) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.ZonedDateTime && newData instanceof Temporal.ZonedDateTime) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.PlainMonthDay && newData instanceof Temporal.PlainMonthDay) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.PlainYearMonth && newData instanceof Temporal.PlainYearMonth) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.Instant && newData instanceof Temporal.Instant) {
        return oldData.equals(newData);
    }

    if (oldData instanceof Temporal.Duration && newData instanceof Temporal.Duration) {
        return Temporal.Duration.compare(oldData, newData) === 0;
    }

    return false;
};

// query-core keeps these internal, so they are copied from it rather than imported.
const hasObjectPrototype = (value: unknown): value is object =>
    Object.prototype.toString.call(value) === "[object Object]";

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
    if (!hasObjectPrototype(value)) {
        return false;
    }

    const objectPrototype: unknown = Object.getPrototypeOf(value);

    if (objectPrototype === null) {
        return true;
    }

    const prototypeConstructor = (objectPrototype as { constructor?: unknown }).constructor;

    if (prototypeConstructor === undefined) {
        return true;
    }

    if (typeof prototypeConstructor !== "function") {
        return false;
    }

    const { prototype } = prototypeConstructor as { prototype: unknown };

    return (
        hasObjectPrototype(prototype) &&
        Object.hasOwn(prototype, "isPrototypeOf") &&
        objectPrototype === Object.prototype
    );
};

const isPlainArray = (value: unknown): value is unknown[] =>
    Array.isArray(value) && value.length === Object.keys(value).length;

const areSetsEquals = (a: Set<unknown>, b: Set<unknown>): boolean => {
    if (a.size !== b.size) {
        return false;
    }

    for (const value of a) {
        if (!b.has(value)) {
            return false;
        }
    }

    return true;
};

const replaceItem = (oldItem: unknown, newItem: unknown, depth: number): unknown => {
    if (
        oldItem === null ||
        newItem === null ||
        typeof oldItem !== "object" ||
        typeof newItem !== "object"
    ) {
        return newItem;
    }

    return extendedReplaceEqualDeep(oldItem, newItem, depth + 1);
};

const replaceArrayItems = (oldData: unknown[], newData: unknown[], depth: number): unknown[] => {
    const oldSize = oldData.length;
    const copy = new Array<unknown>(newData.length);
    let equalItems = 0;

    for (const [index, newItem] of newData.entries()) {
        const oldItem = oldData[index];
        copy[index] = oldItem === newItem ? oldItem : replaceItem(oldItem, newItem, depth);

        if (copy[index] === oldItem && index < oldSize) {
            equalItems += 1;
        }
    }

    return oldSize === newData.length && equalItems === oldSize ? oldData : copy;
};

const replaceObjectProperties = (
    oldData: Record<string, unknown>,
    newData: Record<string, unknown>,
    depth: number,
): Record<string, unknown> => {
    const oldSize = Object.keys(oldData).length;
    const newKeys = Object.keys(newData);
    const copy: Record<string, unknown> = {};
    let equalItems = 0;

    for (const key of newKeys) {
        const oldItem = oldData[key];
        const newItem = newData[key];
        copy[key] = oldItem === newItem ? oldItem : replaceItem(oldItem, newItem, depth);

        if (copy[key] === oldItem && Object.hasOwn(oldData, key)) {
            equalItems += 1;
        }
    }

    return oldSize === newKeys.length && equalItems === oldSize ? oldData : copy;
};

// Mirrors replaceEqualDeep from @tanstack/query-core, which is not extensible, with the
// non-JSON values this app caches settled before the plain array and object branches.
const maxDepth = 500;

export const extendedReplaceEqualDeep = (
    oldData: unknown,
    newData: unknown,
    depth = 0,
): unknown => {
    if (oldData === newData) {
        return oldData;
    }

    if (depth > maxDepth) {
        return newData;
    }

    if (oldData instanceof Set && newData instanceof Set) {
        return areSetsEquals(oldData, newData) ? oldData : newData;
    }

    if (isTemporal(oldData) && isTemporal(newData)) {
        return isTemporalEqual(oldData, newData) ? oldData : newData;
    }

    if (isPlainArray(oldData) && isPlainArray(newData)) {
        return replaceArrayItems(oldData, newData, depth);
    }

    if (isPlainObject(oldData) && isPlainObject(newData)) {
        return replaceObjectProperties(oldData, newData, depth);
    }

    return newData;
};
