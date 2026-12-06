// "Today" is decided in the app timezone, the same way the backend does it.
export const APP_TIMEZONE = import.meta.env.VITE_APP_TIMEZONE || 'Asia/Kolkata'

const format = (options: Intl.DateTimeFormatOptions, locale = 'en-GB') =>
  new Intl.DateTimeFormat(locale, { ...options, timeZone: APP_TIMEZONE })

const dayKeyFormat = format({ year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA')
const longDateFormat = format({ weekday: 'long', day: 'numeric', month: 'long' })
const timeFormat = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const hourFormat = format({ hour: '2-digit', hourCycle: 'h23' })

/** YYYY-MM-DD in the app timezone. */
export const dayKey = (moment: Date | string) => dayKeyFormat.format(new Date(moment))

export const longDate = (moment: Date) => longDateFormat.format(moment)

export const clockTime = (moment: string) => timeFormat.format(new Date(moment))

export function greeting(moment: Date): string {
  const hour = Number(hourFormat.format(moment))
  if (hour >= 5 && hour < 12) return 'Good morning.'
  if (hour >= 12 && hour < 17) return 'Good afternoon.'
  return 'Good evening.'
}
