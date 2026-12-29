import mongoose from "mongoose";

const toolLogSchema = new mongoose.Schema(
  {
    utilisateur: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    role: { type: String, required: true },
    outil: { type: String, required: true, index: true },
    parametres: { type: mongoose.Schema.Types.Mixed, default: {} },
    dureeMs: { type: Number, required: true },
    resultat: { type: String, enum: ["ok", "error", "denied"], required: true },
    erreur: { type: String, default: null },
  },
  { timestamps: true },
);

export default mongoose.model("ToolLog", toolLogSchema);
