import assert from "node:assert/strict";
import test from "node:test";

import {
  accountEmailIsValid,
  accountLoginFailureField,
  accountPasswordIsValid,
} from "../public/js/account-settings.js";

test("Account email validation matches the native client expression", () => {
  assert.equal(accountEmailIsValid("player@example.com"), true);
  assert.equal(accountEmailIsValid("player@example.co"), true);
  assert.equal(accountEmailIsValid("player@localhost"), false);
  assert.equal(accountEmailIsValid("player.example.com"), false);
  assert.equal(accountEmailIsValid(""), false);
});

test("Account password must contain at least eight characters", () => {
  assert.equal(accountPasswordIsValid("12345678"), true);
  assert.equal(accountPasswordIsValid("1234567"), false);
  assert.equal(accountPasswordIsValid(""), false);
});

test("Account login failures map to the same field warnings as the native client", () => {
  assert.equal(accountLoginFailureField({ code: "LOGIN_FAILED" }), "password");
  assert.equal(accountLoginFailureField("EMAIL_PENDING"), "email");
  assert.equal(accountLoginFailureField({ code: "NETWORK_ERROR" }), "");
});
