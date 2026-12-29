import mongoose from "mongoose";
import * as models from "../models/index.js";
import { env } from "./env.js";

export async function connectDb() {
  await mongoose.connect(env.MONGO_URI);
  return mongoose.connection;
}

export async function syncAllIndexes() {
  const modelList = Object.values(models).filter(
    (m) => m && typeof m.syncIndexes === "function",
  );
  await Promise.all(modelList.map((m) => m.syncIndexes()));
}
