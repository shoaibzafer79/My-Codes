"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const CSV_FILE = path.resolve(process.env.REGISTRATIONS_CSV || path.join(os.homedir(), ".form-and-foundry", "registrations.csv"));
const COOKIE_NAME = "gym_owner_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 8192;
const CSV_COLUMNS = ["Submitted At", "Full Name", "Email", "Phone", "Membership", "Preferred Start Date", "Contact Consent"];
const MEMBERSHIPS = {
  standard: "Standard membership",
  student: "Student membership",
  casual: "Casual / short-term access"
};
const rateLimits = new Map();
let writeQueue = Promise.resolve();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function assertConfiguration() {
  if (OWNER_PASSWORD.length < 12) {
    throw new Error("Set OWNER_PASSWORD to a unique password that is at least 12 characters long.");
  }
  if (SESSION_SECRET.length < 32) {
    throw new Error("Set SESSION_SECRET to a random secret that is at least 32 characters long.");
  }
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("PORT must be a valid TCP port number.");
  }
}

function applySecurityHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' https://images.unsplash.com data:; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
}

function sendJson(response, status, value, headers) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    ...headers
  });
  response.end(body);
}

function getClientKey(request) {
  return request.socket.remoteAddress || "unknown";
}

function checkRateLimit(map, key, maxCount, windowMs) {
  const now = Date.now();
  const current = map.get(key);
  if (!current || current.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    if (map.size > 10000) {
      for (const [entryKey, value] of map) {
        if (value.resetAt <= now) map.delete(entryKey);
      }
    }
    return true;
  }
  current.count += 1;
  return current.count <= maxCount;
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(new HttpError(413, "Request is too large."));
        return;
      }
      const contentType = (request.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      if (contentType !== "application/json") {
        reject(new HttpError(415, "Send the form as JSON."));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new HttpError(400, "The request body is not valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function hasUnsafeControlCharacters(value) {
  return /[\u0000-\u001f\u007f]/.test(value);
}

function validateRegistration(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Please provide valid registration details.");
  }
  const name = typeof value.name === "string" ? value.name.trim() : "";
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
  const phone = typeof value.phone === "string" ? value.phone.trim() : "";
  const startDate = typeof value.startDate === "string" ? value.startDate : "";
  const membership = typeof value.membership === "string" && Object.prototype.hasOwnProperty.call(MEMBERSHIPS, value.membership)
    ? MEMBERSHIPS[value.membership]
    : "";
  const date = new Date(`${startDate}T00:00:00.000Z`);

  if (!name || name.length > 100 || hasUnsafeControlCharacters(name)) {
    throw new HttpError(400, "Enter a valid name (up to 100 characters).");
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "Enter a valid email address.");
  }
  if (phone.length > 30 || hasUnsafeControlCharacters(phone)) {
    throw new HttpError(400, "Enter a valid phone number (up to 30 characters).");
  }
  if (!membership) {
    throw new HttpError(400, "Choose one of the available membership options.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== startDate) {
    throw new HttpError(400, "Choose a valid preferred start date.");
  }
  if (value.consent !== true) {
    throw new HttpError(400, "Please agree to be contacted about your registration.");
  }

  return {
    createdAt: new Date().toISOString(),
    name,
    email,
    phone,
    membership,
    startDate,
    consent: "Yes"
  };
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function serializeCsvRow(values) {
  return values.map(csvCell).join(",");
}

function parseCsvRow(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted) {
      if (character === '"' && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === ",") {
      cells.push(cell);
      cell = "";
    } else if (character === '"' && cell.length === 0) {
      quoted = true;
    } else {
      cell += character;
    }
  }
  cells.push(cell);
  return cells;
}

function restoreCsvCell(value) {
  return value.replace(/^'([\u0000-\u0020]*[=+\-@])/, "$1");
}

function csvToRegistrations(contents) {
  const lines = contents.split(/\r?\n/).filter(Boolean);
  return lines.slice(1).map((line) => {
    const row = parseCsvRow(line);
    return {
      createdAt: restoreCsvCell(row[0] || ""),
      name: restoreCsvCell(row[1] || ""),
      email: restoreCsvCell(row[2] || ""),
      phone: restoreCsvCell(row[3] || ""),
      membership: restoreCsvCell(row[4] || ""),
      startDate: restoreCsvCell(row[5] || ""),
      consent: restoreCsvCell(row[6] || "")
    };
  });
}

async function appendRegistration(registration) {
  const operation = writeQueue.then(async () => {
    await fs.mkdir(path.dirname(CSV_FILE), { recursive: true });
    let includeHeader = false;
    try {
      const file = await fs.stat(CSV_FILE);
      includeHeader = file.size === 0;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      includeHeader = true;
    }
    const rows = [];
    if (includeHeader) rows.push(serializeCsvRow(CSV_COLUMNS));
    rows.push(serializeCsvRow([
      registration.createdAt,
      registration.name,
      registration.email,
      registration.phone,
      registration.membership,
      registration.startDate,
      registration.consent
    ]));
    await fs.appendFile(CSV_FILE, `${rows.join("\r\n")}\r\n`, { encoding: "utf8", mode: 0o600 });
  });
  writeQueue = operation.catch((error) => {
    console.error("Could not write a membership registration to the CSV file.", error);
  });
  return operation;
}

async function readRegistrations() {
  await writeQueue;
  try {
    const contents = await fs.readFile(CSV_FILE, "utf8");
    return csvToRegistrations(contents).reverse();
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

function createSessionToken() {
  const issuedAt = Math.floor(Date.now() / 1000).toString();
  const signature = crypto.createHmac("sha256", SESSION_SECRET).update(issuedAt).digest("hex");
  return `${issuedAt}.${signature}`;
}

function isOwnerAuthenticated(request) {
  const cookies = request.headers.cookie || "";
  const sessionCookie = cookies.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!sessionCookie) return false;
  const token = sessionCookie.slice(COOKIE_NAME.length + 1);
  const [issuedAt, signature, extra] = token.split(".");
  if (!issuedAt || !signature || extra || !/^\d+$/.test(issuedAt) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const timestamp = Number(issuedAt);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestamp) || timestamp > now || now - timestamp > SESSION_DURATION_SECONDS) return false;
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(issuedAt).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

function sessionCookie(value, maxAge) {
  const isLocalHost = HOST === "127.0.0.1" || HOST === "localhost" || HOST === "::1";
  const secure = process.env.NODE_ENV === "production" || !isLocalHost ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

function safePasswordMatches(candidate) {
  if (typeof candidate !== "string" || candidate.length > 1024) return false;
  const expected = crypto.createHash("sha256").update(OWNER_PASSWORD).digest();
  const received = crypto.createHash("sha256").update(candidate).digest();
  return crypto.timingSafeEqual(expected, received);
}

async function handleApi(request, response, pathname) {
  if (request.method === "POST" && pathname === "/api/registrations") {
    if (!checkRateLimit(rateLimits, `registration:${getClientKey(request)}`, 30, 60 * 1000)) {
      throw new HttpError(429, "Too many registration attempts. Please wait a minute and try again.");
    }
    const registration = validateRegistration(await readJsonBody(request));
    await appendRegistration(registration);
    sendJson(response, 201, { message: "Registration received." });
    return;
  }

  if (request.method === "POST" && pathname === "/api/owner/login") {
    const clientKey = `login:${getClientKey(request)}`;
    if (!checkRateLimit(rateLimits, clientKey, 5, 15 * 60 * 1000)) {
      throw new HttpError(429, "Too many sign-in attempts. Please try again in 15 minutes.");
    }
    const body = await readJsonBody(request);
    if (!safePasswordMatches(body && body.password)) {
      throw new HttpError(401, "Incorrect owner password.");
    }
    rateLimits.delete(clientKey);
    sendJson(response, 200, { message: "Signed in." }, {
      "Set-Cookie": sessionCookie(createSessionToken(), SESSION_DURATION_SECONDS)
    });
    return;
  }

  if (pathname.startsWith("/api/owner/") && !isOwnerAuthenticated(request)) {
    throw new HttpError(401, "Please sign in as the gym owner.");
  }

  if (request.method === "GET" && pathname === "/api/owner/registrations") {
    sendJson(response, 200, { registrations: await readRegistrations() });
    return;
  }

  if (request.method === "GET" && pathname === "/api/owner/export.csv") {
    let contents;
    try {
      contents = await fs.readFile(CSV_FILE, "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      contents = `${serializeCsvRow(CSV_COLUMNS)}\r\n`;
    }
    response.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="gym-registrations.csv"',
      "Cache-Control": "no-store",
      "Content-Length": Buffer.byteLength(contents)
    });
    response.end(contents);
    return;
  }

  if (request.method === "POST" && pathname === "/api/owner/logout") {
    sendJson(response, 200, { message: "Signed out." }, { "Set-Cookie": sessionCookie("", 0) });
    return;
  }

  throw new HttpError(404, "Not found.");
}

async function serveStatic(request, response, pathname) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    throw new HttpError(405, "Method not allowed.");
  }
  const files = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/index.html": ["index.html", "text/html; charset=utf-8"],
    "/styles.css": ["styles.css", "text/css; charset=utf-8"],
    "/script.js": ["script.js", "text/javascript; charset=utf-8"]
  };
  const file = files[pathname];
  if (!file) throw new HttpError(404, "Not found.");
  const content = await fs.readFile(path.join(__dirname, file[0]));
  response.writeHead(200, {
    "Content-Type": file[1],
    "Content-Length": content.length,
    "Cache-Control": "no-cache"
  });
  response.end(request.method === "HEAD" ? undefined : content);
}

function createServer() {
  assertConfiguration();
  return http.createServer(async (request, response) => {
    applySecurityHeaders(response);
    try {
      const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
      if (url.pathname.startsWith("/api/")) {
        await handleApi(request, response, url.pathname);
      } else {
        await serveStatic(request, response, url.pathname);
      }
    } catch (error) {
      if (response.headersSent) {
        response.destroy(error);
        return;
      }
      if (error instanceof HttpError) {
        sendJson(response, error.status, { error: error.message });
        return;
      }
      console.error("Request failed.", error);
      sendJson(response, 500, { error: "The server could not complete the request. Please try again later." });
    }
  });
}

if (require.main === module) {
  try {
    const server = createServer();
    server.listen(PORT, HOST, () => {
      console.log(`Form & Foundry is available at http://${HOST}:${PORT}`);
      console.log(`Private registration CSV: ${CSV_FILE}`);
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { createServer, csvToRegistrations, parseCsvRow, serializeCsvRow, validateRegistration };
