import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";
import { Absence, Appointment, Doctor, Schedule } from "../models/index.js";
import { AppError } from "../middlewares/errorHandler.js";
import { DISPLAY_TZ } from "../config/timezone.js";

dayjs.extend(utc);
dayjs.extend(timezone);

const ACTIVE_APPOINTMENT_STATUSES = ["RESERVE", "CONFIRME", "HONORE", "ABSENT"];

function parseHHmm(hhmm) {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return { hours, minutes };
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && aEnd > bStart;
}

export function generateDaySlots({ dayStr, schedule, absences, appointments }) {
  if (!schedule) return [];

  const { hours: startH, minutes: startM } = parseHHmm(schedule.heureDebut);
  const { hours: endH, minutes: endM } = parseHHmm(schedule.heureFin);
  const stepMin = schedule.dureeConsultation;

  const dayStartTunis = dayjs.tz(
    `${dayStr} 00:00`,
    "YYYY-MM-DD HH:mm",
    DISPLAY_TZ,
  );
  const windowStart = dayStartTunis
    .hour(startH)
    .minute(startM)
    .second(0)
    .millisecond(0);
  const windowEnd = dayStartTunis
    .hour(endH)
    .minute(endM)
    .second(0)
    .millisecond(0);

  if (!windowEnd.isAfter(windowStart)) return [];

  const slots = [];
  let cursor = windowStart;

  while (
    cursor.add(stepMin, "minute").isSameOrBefore?.(windowEnd) ??
    !cursor.add(stepMin, "minute").isAfter(windowEnd)
  ) {
    const slotStartUtc = cursor.utc().toDate();
    const slotEndUtc = cursor.add(stepMin, "minute").utc().toDate();

    const blockedByAbsence = absences.some((abs) =>
      overlaps(
        slotStartUtc,
        slotEndUtc,
        new Date(abs.debut),
        new Date(abs.fin),
      ),
    );

    const blockedByAppt = appointments.some((appt) =>
      overlaps(
        slotStartUtc,
        slotEndUtc,
        new Date(appt.debut),
        new Date(appt.fin),
      ),
    );

    if (!blockedByAbsence && !blockedByAppt) {
      slots.push({
        debut: slotStartUtc.toISOString(),
        fin: slotEndUtc.toISOString(),
        affichageTunis: cursor.tz(DISPLAY_TZ).format("YYYY-MM-DD HH:mm"),
      });
    }

    cursor = cursor.add(stepMin, "minute");
  }

  return slots;
}

export async function getAvailableSlots({ doctorId, fromDate, toDate }) {
  const doctor = await Doctor.findById(doctorId).select("_id valide").lean();
  if (!doctor || !doctor.valide) {
    throw new AppError(404, "Validated doctor not found", "DOCTOR_NOT_FOUND");
  }

  const startRangeUtc = dayjs
    .tz(`${fromDate} 00:00`, "YYYY-MM-DD HH:mm", DISPLAY_TZ)
    .utc()
    .toDate();
  const endRangeUtc = dayjs
    .tz(`${toDate} 23:59`, "YYYY-MM-DD HH:mm", DISPLAY_TZ)
    .utc()
    .toDate();

  if (endRangeUtc < startRangeUtc) {
    throw new AppError(
      400,
      "toDate must be on or after fromDate",
      "INVALID_DATE_RANGE",
    );
  }

  const [schedules, absences, appointments] = await Promise.all([
    Schedule.find({ medecin: doctorId }).lean(),
    Absence.find({
      medecin: doctorId,
      debut: { $lt: endRangeUtc },
      fin: { $gt: startRangeUtc },
    }).lean(),
    Appointment.find({
      medecin: doctorId,
      statut: { $in: ACTIVE_APPOINTMENT_STATUSES },
      debut: { $lt: endRangeUtc },
      fin: { $gt: startRangeUtc },
    })
      .select("debut fin")
      .lean(),
  ]);

  const scheduleByDay = new Map(schedules.map((s) => [s.jourSemaine, s]));
  const result = [];

  let dayCursor = dayjs.tz(fromDate, "YYYY-MM-DD", DISPLAY_TZ).startOf("day");
  const lastDay = dayjs.tz(toDate, "YYYY-MM-DD", DISPLAY_TZ).startOf("day");

  while (!dayCursor.isAfter(lastDay)) {
    const dayStr = dayCursor.format("YYYY-MM-DD");
    const dayOfWeek = dayCursor.day();
    const schedule = scheduleByDay.get(dayOfWeek);

    result.push({
      jour: dayStr,
      slots: generateDaySlots({ dayStr, schedule, absences, appointments }),
    });

    dayCursor = dayCursor.add(1, "day");
  }

  return result;
}
