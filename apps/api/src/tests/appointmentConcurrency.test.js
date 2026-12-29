import mongoose from "mongoose";
import request from "supertest";
import app from "../app.js";
import { connectDb, syncAllIndexes } from "../config/db.js";
import { signAccessToken } from "../middlewares/auth.js";
import {
  Appointment,
  Cabinet,
  Doctor,
  Patient,
  Schedule,
  User,
} from "../models/index.js";

describe("POST /api/appointments concurrency", () => {
  let token;
  let doctor;
  let patients = [];
  let cabinet;
  let users = [];

  const slotStart = "2026-07-02T09:00:00.000Z";
  const slotEnd = "2026-07-02T09:30:00.000Z";

  beforeAll(async () => {
    await connectDb();
    await syncAllIndexes();

    cabinet = await Cabinet.create({
      nom: "Cabinet Test Concurrence",
      adresse: "Rue Habib Bourguiba",
      ville: "Sfax",
      location: { type: "Point", coordinates: [10.7603, 34.7406] },
    });

    const docUser = await User.create({
      nom: "Dr Test Concurrence",
      email: `doc-conc-${Date.now()}@tabibi.test`,
      motDePasse: "hashed_test_password_123",
      role: "medecin",
      actif: true,
    });
    users.push(docUser);

    doctor = await Doctor.create({
      user: docUser._id,
      specialite: "Dentisterie",
      numeroOrdre: `TN-TEST-${Date.now()}`,
      cabinet: cabinet._id,
      tarif: 60,
      langues: ["fr", "ar"],
      conventionne: true,
      valide: true,
    });

    await Schedule.create({
      medecin: doctor._id,
      jourSemaine: 4,
      heureDebut: "09:00",
      heureFin: "12:00",
      dureeConsultation: 30,
    });

    for (let i = 0; i < 10; i += 1) {
      const u = await User.create({
        nom: `Patient Conc ${i}`,
        email: `pat-conc-${i}-${Date.now()}@tabibi.test`,
        motDePasse: "hashed_test_password_123",
        role: "patient",
        actif: true,
      });
      const p = await Patient.create({
        user: u._id,
        titulaire: u._id,
        dateNaissance: new Date("1995-05-10T00:00:00.000Z"),
      });
      users.push(u);
      patients.push(p);
    }

    const adminUser = await User.create({
      nom: "Admin Conc",
      email: `admin-conc-${Date.now()}@tabibi.test`,
      motDePasse: "hashed_test_password_123",
      role: "admin",
      actif: true,
    });
    users.push(adminUser);
    token = signAccessToken(adminUser);
  });

  afterAll(async () => {
    await Appointment.deleteMany({ medecin: doctor._id });
    await Schedule.deleteMany({ medecin: doctor._id });
    await Doctor.deleteOne({ _id: doctor._id });
    await Patient.deleteMany({ _id: { $in: patients.map((p) => p._id) } });
    await Cabinet.deleteOne({ _id: cabinet._id });
    await User.deleteMany({ _id: { $in: users.map((u) => u._id) } });
    await mongoose.disconnect();
  });

  test("allows only 1 of 10 simultaneous bookings on the same slot", async () => {
    const responses = await Promise.all(
      patients.map((patient) =>
        request(app)
          .post("/api/appointments")
          .set("Authorization", `Bearer ${token}`)
          .send({
            medecin: doctor._id.toString(),
            patient: patient._id.toString(),
            debut: slotStart,
            fin: slotEnd,
            motif: "Test concurrence",
          }),
      ),
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    const non201 = responses.filter((r) => r.status !== 201);


    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(9);
  });
});
