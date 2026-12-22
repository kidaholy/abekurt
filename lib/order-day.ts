// Order numbers restart from 1 each day.
// The day boundary uses Ethiopia time (Africa/Addis_Ababa, UTC+3 all year).

export const ORDER_TIMEZONE = "Africa/Addis_Ababa"
const ORDER_TIMEZONE_OFFSET = "+03:00"

// Returns the order day key in YYYY-MM-DD format for the given moment
export function getOrderDay(date: Date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: ORDER_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(date)
    const get = (type: string) => parts.find(p => p.type === type)?.value || ""
    return `${get("year")}-${get("month")}-${get("day")}`
}

// Returns the UTC start and end instants of the order day that contains the given moment
export function getOrderDayRange(date: Date = new Date()): { start: Date; end: Date; day: string } {
    const day = getOrderDay(date)
    const start = new Date(`${day}T00:00:00.000${ORDER_TIMEZONE_OFFSET}`)
    const end = new Date(`${day}T23:59:59.999${ORDER_TIMEZONE_OFFSET}`)
    return { start, end, day }
}
