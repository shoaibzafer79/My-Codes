"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { csvToRegistrations, parseCsvRow, serializeCsvRow, validateRegistration } = require("./server");

const validRegistration = {
  name: "Taylor Member",
  email: "taylor@example.com",
  phone: "",
  membership: "standard",
  startDate: "2026-12-09",
  consent: true
};

test("validates the membership option and contact consent on the server", () => {
  assert.throws(
    () => validateRegistration({ ...validRegistration, membership: "toString" }),
    (error) => error.status === 400
  );
  assert.throws(
    () => validateRegistration({ ...validRegistration, consent: false }),
    (error) => error.status === 400
  );
});

test("rejects invalid calendar dates", () => {
  assert.throws(
    () => validateRegistration({ ...validRegistration, startDate: "2026-02-31" }),
    (error) => error.status === 400
  );
});

test("CSV quoting preserves commas and quotes in registration details", () => {
  const cells = ["Submitted At", "Full Name", "Email", "Phone", "Membership", "Preferred Start Date", "Contact Consent"];
  const row = ["2026-12-09T01:00:00.000Z", 'Taylor "T" Member, Jr.', "taylor@example.com", "", "Standard membership", "2026-12-09", "Yes"];
  const csv = `${serializeCsvRow(cells)}\r\n${serializeCsvRow(row)}\r\n`;
  const registration = csvToRegistrations(csv)[0];
  assert.equal(registration.name, 'Taylor "T" Member, Jr.');
  assert.equal(registration.email, "taylor@example.com");
});

test("CSV fields that could be spreadsheet formulas are stored as text", () => {
  assert.equal(serializeCsvRow(["=1+1", "safe"]), '"\'=1+1","safe"');
  assert.deepEqual(parseCsvRow('"a,b","say ""hello"""'), ["a,b", 'say "hello"']);
});
