import { createApp } from "./app";
import { config } from "./config";

const app = createApp();
app.listen(config.port, () => {
  console.log(`learning-platform-api listening on http://localhost:${config.port}`);
  console.log(`Swagger docs: http://localhost:${config.port}/api/docs`);
});
