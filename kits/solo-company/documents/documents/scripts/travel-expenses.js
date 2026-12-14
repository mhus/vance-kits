// Calculates a domestic travel expense report. This is the code of the tool
// travel_expense_calculate (_vance/server-tools/), which declares the inputs.
(function () {
  const input = {
    start, end, overnightStay, country, meals, vehicle, km, overnights, receipts, advance,
  };
  const path = 'documents/rules/travel-rates.json';
  const rates = JSON.parse(vance.tools.call('doc_read', { path }).content);
  const cents = (x) => Math.round(x * 100) / 100;
  const fail = (message) => { throw new Error(message); };
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 60 * 60 * 1000;
  const iso = (ms) => new Date(ms).toISOString();

  // Reading the parts back catches dates that do not exist, such as 30 February.
  const stamp = (name) => {
    const text = input[name] || '';
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text);
    const ms = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : NaN;
    if (!m || iso(ms).slice(0, 16) !== text) fail(name + ' must be a real time, YYYY-MM-DDTHH:mm');
    return ms;
  };

  const amount = (value, name) => {
    if (value === null || value === undefined) return 0;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      fail(name + ' must be a number of 0 or more');
    }
    return value;
  };

  const list = (name) => {
    if (!input[name]) return [];
    let value;
    try {
      value = JSON.parse(input[name]);
    } catch (e) {
      fail(name + ' must be a JSON array');
    }
    const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
    if (!Array.isArray(value) || !value.every(isObject)) fail(name + ' must be a JSON array of objects');
    return value;
  };

  const from = stamp('start');
  const to = stamp('end');
  if (to <= from) fail('end must be after start');
  if ((input.country || 'DE') !== rates.country) {
    fail('trips abroad are not supported: there are rates for ' + rates.country + ' only');
  }
  const year = input.start.slice(0, 4);
  if (input.end.slice(0, 4) !== year) fail('split a trip over the new year into two reports');
  const rate = rates.years[year];
  if (!rate) fail('documents/rules/travel-rates.json has no rates for ' + year);

  // A return at 00:00 ends the day before, it does not start another one.
  const first = Math.floor(from / dayMs);
  const last = Math.floor((to - 1) / dayMs);
  const dates = [];
  for (let day = first; day <= last; day++) dates.push(iso(day * dayMs).slice(0, 10));

  const stayed = input.overnightStay === true;
  if (dates.length > 1 && typeof input.overnightStay !== 'boolean') {
    fail('overnightStay is required for a trip over more than one day');
  }
  if (dates.length > 2 && !stayed) fail('a trip over more than two days has overnight stays');

  // Allowance per day. Two days without an overnight stay count as one absence,
  // paid once, on the day with the longer part (§9 Abs. 4a Satz 3 Nr. 3 EStG).
  const over8 = to - from > 8 * hourMs;
  let paidDay = 0;
  if (dates.length === 2 && to - (first + 1) * dayMs > (first + 1) * dayMs - from) paidDay = 1;
  const allowance = (i) => {
    if (dates.length === 1) return over8 ? rate.partialDay : 0;
    if (!stayed) return over8 && i === paidDay ? rate.partialDay : 0;
    return i === 0 || i === dates.length - 1 ? rate.partialDay : rate.fullDay;
  };

  // Meals somebody else paid for. Named twice is still deducted once.
  const provided = {};
  for (const entry of list('meals')) {
    if (!dates.includes(entry.date)) fail('meal outside the trip: ' + entry.date);
    const day = provided[entry.date] || (provided[entry.date] = {});
    for (const meal of ['breakfast', 'lunch', 'dinner']) {
      if (entry[meal] !== undefined && typeof entry[meal] !== 'boolean') fail(meal + ' must be true or false');
      if (entry[meal]) day[meal] = true;
    }
  }

  const days = dates.map((date, i) => {
    // Meals of a day without its own allowance count against the one that has it.
    const meal = !stayed && dates.length === 2
      ? { ...provided[dates[1 - paidDay]], ...provided[dates[paidDay]] }
      : provided[date] || {};
    const full = allowance(i);
    let reduction = 0;
    for (const key of ['breakfast', 'lunch', 'dinner']) {
      if (meal[key]) reduction += rate.mealReduction[key] * rate.fullDay;
    }
    return { date, allowance: cents(full), reduction: cents(Math.min(reduction, full)) };
  });

  const distance = amount(input.km, 'km');
  if (distance > 0 && !(input.vehicle in rate.kilometre)) fail('vehicle must be car or motorcycle');
  const mileage = distance > 0 ? distance * rate.kilometre[input.vehicle] : 0;

  const nights = amount(input.overnights, 'overnights');
  const possible = stayed ? dates.length - 1 : 0;
  if (!Number.isInteger(nights) || nights > possible) {
    fail('overnights must be a whole number up to the ' + possible + ' nights of the trip');
  }
  const overnight = nights * rate.overnight;

  const listed = list('receipts').map((r) => {
    const value = amount(r.amount, 'receipt amount');
    if (value === 0) fail('receipt without an amount: ' + r.what);
    return { date: r.date, what: r.what, amount: cents(value) };
  });

  const totals = {
    dailyAllowance: cents(days.reduce((s, d) => s + d.allowance - d.reduction, 0)),
    mileage: cents(mileage),
    overnight: cents(overnight),
    receipts: cents(listed.reduce((s, r) => s + r.amount, 0)),
  };
  totals.total = cents(totals.dailyAllowance + totals.mileage + totals.overnight + totals.receipts);
  totals.advance = cents(amount(input.advance, 'advance'));
  totals.payOut = cents(totals.total - totals.advance);

  return {
    currency: rates.currency, year, rates: rate, days, receipts: listed, totals,
    nextSteps: 'Write the report from documents/templates/travel-expense.md with these figures, '
      + 'then add its card with kanban_card_create on documents/claims, column draft. '
      + 'The report is not finished without the card.',
  };
})();
