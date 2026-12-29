import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";

dayjs.extend(utc);
dayjs.extend(timezone);

export const DISPLAY_TZ = "Africa/Tunis";

export function toUtcDate(value) {
  return dayjs(value).utc().toDate();
}

export function formatTunis(date, format = "YYYY-MM-DD HH:mm") {
  return dayjs(date).tz(DISPLAY_TZ).format(format);
}
