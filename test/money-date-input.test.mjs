import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const match = html.match(/<script id="register-money">([\s\S]*?)<\/script>/);
assert.ok(match, "register money helpers should live in index.html");

const sandbox = {};
vm.runInNewContext(match[1], sandbox);
const RM = sandbox.RegisterMoney;
assert.ok(RM, "RegisterMoney should be defined");

function typeDigits(sequence) {
  let previous = "";
  let display = "";
  const shown = [];
  for (const chunk of sequence) {
    const raw = display + chunk;
    const next = RM.nextAmountState(previous, raw, false, false, false);
    previous = next.digits;
    display = next.display;
    shown.push(display);
  }
  return shown;
}

test("typed digits always keep the decimal before the last two places", () => {
  assert.deepEqual(typeDigits(["1", "2", "3", "4"]), ["0.01", "0.12", "1.23", "12.34"]);
  assert.equal(RM.formatAmountDigits("5"), "0.05");
  assert.equal(RM.formatAmountDigits("50"), "0.50");
  assert.equal(RM.formatAmountDigits("0"), "0.00");
  assert.equal(RM.formatAmountValue(12.5, false), "12.50");
  assert.equal(RM.formatAmountValue(0, false), "");
  assert.equal(RM.formatAmountValue(-8, true), "-8.00");
});

test("backspace removes one typed digit, including from 0.00", () => {
  let state = RM.nextAmountState("", "12.34", false, false, false);
  state = RM.nextAmountState(state.digits, "12.3", true, false, false);
  assert.equal(state.display, "1.23");
  state = RM.nextAmountState(state.digits, "1.2", true, false, false);
  assert.equal(state.display, "0.12");
  state = RM.nextAmountState("0", "0.0", true, false, false);
  assert.equal(state.display, "");
  state = RM.nextAmountState("5", "0.0", false, false, false);
  assert.equal(state.display, "");
});

test("pasted dollar amounts keep their cents instead of shifting digits", () => {
  const pasted = RM.nextAmountState("", "12.5", false, false, true);
  assert.equal(pasted.display, "12.50");
  assert.equal(pasted.amount, 12.5);
  const typed = RM.nextAmountState("12", "0.125", false, false, false);
  assert.equal(typed.display, "1.25");
});

test("new rows reuse a changed date only for the open session", () => {
  assert.match(html, /const ENTRY_DATE_SESSION_KEY = "digital-register-entry-date-v1"/);
  assert.match(html, /sessionStorage\.setItem\(ENTRY_DATE_SESSION_KEY/);
  assert.match(html, /sessionStorage\.getItem\(ENTRY_DATE_SESSION_KEY\)/);
  assert.doesNotMatch(html, /localStorage\.setItem\(ENTRY_DATE_SESSION_KEY/);
  assert.match(html, /function entryDateISO\(\)/);
  assert.match(html, /rememberSessionEntryDate\(value\)/);
  assert.match(html, /date: entryDateISO\(\)/);
  const defaults = html.match(/date: entryDateISO\(\)/g) || [];
  assert.ok(defaults.length >= 2, "new entry rows should use the held session date");
  assert.match(html, /isBlankDraft\(state\.txns\[i\]\) && state\.txns\[i\]\.date !== entryDateISO\(\)/);
});

test("amount fields are text inputs that format while typing", () => {
  assert.match(html, /data-field="payment" class="money" type="text"/);
  assert.match(html, /data-field="deposit" class="money" type="text"/);
  assert.match(html, /id="beginning-balance"[\s\S]*type="text"/);
  assert.match(html, /id="budget-amount-input"[\s\S]*type="text"/);
  assert.match(html, /bindMoneyInput\(beginningInput, true/);
  assert.match(html, /bindMoneyInput\(budgetAmountInput, false\)/);
});
