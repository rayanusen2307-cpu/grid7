import test from "node:test";
import assert from "node:assert/strict";
import { annuity, monthly, moneyShort } from "./finance.ts";

test("аннуитет", () => {
  // Эталон: 1 000 000 под 12% на 12 мес. = 88 848,79
  assert.ok(Math.abs(annuity(1_000_000, 12, 12) - 88_848.79) < 0.01);
  assert.equal(annuity(1200, 0, 12), 100);
  assert.equal(annuity(0, 12, 12), 0);
  // Остаток долга после всех платежей равен нулю
  const n = 60, i = 0.18 / 12, pay = monthly(100_000_000);
  let debt = 70_000_000;
  for (let k = 0; k < n; k++) debt = debt * (1 + i) - pay;
  assert.ok(Math.abs(debt) < 1);
});

test("короткие суммы", () => {
  assert.equal(moneyShort(165e6).replace(/\s/g, " "), "165 млн ₸");
  assert.equal(moneyShort(1.45e9).replace(/\s/g, " "), "1,45 млрд ₸");
});
