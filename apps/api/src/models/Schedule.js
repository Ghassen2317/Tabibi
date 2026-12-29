import mongoose from "mongoose";

const scheduleSchema = new mongoose.Schema(
  {
    medecin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Doctor",
      required: true,
      index: true,
    },
    jourSemaine: { type: Number, min: 0, max: 6, required: true },
    heureDebut: { type: String, required: true },
    heureFin: { type: String, required: true },
    dureeConsultation: { type: Number, required: true, min: 5, max: 240 },
  },
  { timestamps: true },
);

scheduleSchema.index({ medecin: 1, jourSemaine: 1 }, { unique: true });

export default mongoose.model("Schedule", scheduleSchema);
