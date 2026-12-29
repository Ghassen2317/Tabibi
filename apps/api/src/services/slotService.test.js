import { jest } from "@jest/globals";

const mockDoctorFindById = jest.fn();
const mockScheduleFind = jest.fn();
const mockAbsenceFind = jest.fn();
const mockAppointmentFind = jest.fn();

jest.unstable_mockModule("../models/index.js", () => ({
  Doctor: { findById: mockDoctorFindById },
  Schedule: { find: mockScheduleFind },
  Absence: { find: mockAbsenceFind },
  Appointment: { find: mockAppointmentFind },
}));

const { generateDaySlots, getAvailableSlots } =
  await import("./slotService.js");

function leanQuery(value) {
  return {
    select: jest.fn().mockReturnThis(),
    lean: jest.fn().mockResolvedValue(value),
  };
}

describe("generateDaySlots", () => {
  const schedule = {
    jourSemaine: 4,
    heureDebut: "09:00",
    heureFin: "10:30",
    dureeConsultation: 30,
  };

  test("subtracts absences and existing appointments from schedule", () => {
    const absences = [
      {
        debut: "2026-05-07T08:00:00.000Z",
        fin: "2026-05-07T08:30:00.000Z",
      },
    ];
    const appointments = [
      {
        debut: "2026-05-07T09:00:00.000Z",
        fin: "2026-05-07T09:30:00.000Z",
      },
    ];

    const slots = generateDaySlots({
      dayStr: "2026-05-07",
      schedule,
      absences,
      appointments,
    });

    expect(slots).toHaveLength(1);
    expect(slots[0].affichageTunis).toBe("2026-05-07 09:30");
  });

  test("returns empty array when schedule is missing or window is invalid", () => {
    expect(
      generateDaySlots({
        dayStr: "2026-05-07",
        schedule: null,
        absences: [],
        appointments: [],
      }),
    ).toEqual([]);

    expect(
      generateDaySlots({
        dayStr: "2026-05-07",
        schedule: {
          jourSemaine: 4,
          heureDebut: "11:00",
          heureFin: "09:00",
          dureeConsultation: 30,
        },
        absences: [],
        appointments: [],
      }),
    ).toEqual([]);
  });

  test("allows boundary touch and blocks partial overlap", () => {
    const slots = generateDaySlots({
      dayStr: "2026-05-07",
      schedule: {
        jourSemaine: 4,
        heureDebut: "09:00",
        heureFin: "10:00",
        dureeConsultation: 30,
      },
      absences: [
        {
          debut: "2026-05-07T08:15:00.000Z",
          fin: "2026-05-07T08:30:00.000Z",
        },
      ],
      appointments: [
        {
          debut: "2026-05-07T07:30:00.000Z",
          fin: "2026-05-07T08:00:00.000Z",
        },
      ],
    });

    expect(slots).toHaveLength(1);
    expect(slots[0].affichageTunis).toBe("2026-05-07 09:30");
  });
});

describe("getAvailableSlots", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("throws 404 when doctor is missing or unvalidated", async () => {
    mockDoctorFindById.mockReturnValueOnce(leanQuery(null));
    await expect(
      getAvailableSlots({
        doctorId: "doc-1",
        fromDate: "2026-05-07",
        toDate: "2026-05-07",
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: "DOCTOR_NOT_FOUND" });

    mockDoctorFindById.mockReturnValueOnce(
      leanQuery({ _id: "doc-2", valide: false }),
    );
    await expect(
      getAvailableSlots({
        doctorId: "doc-2",
        fromDate: "2026-05-07",
        toDate: "2026-05-07",
      }),
    ).rejects.toMatchObject({ statusCode: 404, code: "DOCTOR_NOT_FOUND" });
  });

  test("throws 400 when toDate is before fromDate", async () => {
    mockDoctorFindById.mockReturnValueOnce(
      leanQuery({ _id: "doc-1", valide: true }),
    );
    await expect(
      getAvailableSlots({
        doctorId: "doc-1",
        fromDate: "2026-05-09",
        toDate: "2026-05-07",
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_DATE_RANGE" });
  });

  test("returns multi-day Africa/Tunis slots subtracting absences and appointments", async () => {
    mockDoctorFindById.mockReturnValueOnce(
      leanQuery({ _id: "doc-1", valide: true }),
    );
    mockScheduleFind.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue([
        {
          jourSemaine: 4,
          heureDebut: "09:00",
          heureFin: "10:00",
          dureeConsultation: 30,
        },
      ]),
    });
    mockAbsenceFind.mockReturnValueOnce({
      lean: jest.fn().mockResolvedValue([]),
    });
    mockAppointmentFind.mockReturnValueOnce(leanQuery([]));

    const days = await getAvailableSlots({
      doctorId: "doc-1",
      fromDate: "2026-05-07",
      toDate: "2026-05-08",
    });

    expect(days).toHaveLength(2);
    expect(days[0].jour).toBe("2026-05-07");
    expect(days[0].slots).toHaveLength(2);
    expect(days[1].jour).toBe("2026-05-08");
    expect(days[1].slots).toEqual([]);
  });
});
