import app from "./app.js";
import { env } from "./config/env.js";
import { connectDb, syncAllIndexes } from "./config/db.js";

await connectDb();
await syncAllIndexes();

app.listen(env.PORT, () => {
  console.log(`Tabibi API listening on http://localhost:${env.PORT}`);
});
