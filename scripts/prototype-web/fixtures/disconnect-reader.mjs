// Loaded only in the diagnostic's child process by the PostgreSQL integration test.
import { createRequire } from "node:module";

const require = createRequire(new URL("../../../services/ingestion/package.json", import.meta.url));
const { Client } = require("pg");
const query = Client.prototype.query;

Client.prototype.query = function (...args) {
  const pending = query.apply(this, args);
  this.connection.stream.destroy();
  return pending;
};
