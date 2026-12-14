// Calculates a domestic travel expense report. This is the code of the tool
// travel_expense_calculate (_vance/server-tools/), which declares the inputs.
(function () {
  const input = { start, end, country, meals, vehicle, km, overnights, receipts, advance };
  const path = 'documents/rules/travel-rates.json';
  const rates = JSON.parse(vance.tools.call('doc_read', { path }).content);
  const cents = (x) => Math.round(x * 100) / 100;
  const fail = (message) => { throw new Error(message); };

  const stamp = (name) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input[name] || '');
    if (!m) fail(name + ' must be given as YYYY-MM-DDTHH:mm');
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  };
  const list = (name) => {
    if (!input[name]) return [];
    let value;
    try {
      value = JSON.parse(input[name]);
    } catch (e) {
      fail(name + ' must be a JSON array');
    }
    if (!Array.isArray(value)) fail(name + ' must be a JSON array');
    return value;
  };
  const provided = list('meals');
  const from = stamp('start');
  const to = stamp('end');
  if (to <= from) fail('end must be after start');
  if ((input.country || 'DE') !== rates.country) fail('no rates for country ' + input.country);

  const year = start.slice(0, 4);
  const rate = rates.years[year];
  if (!rate || end.slice(0, 4) !== year) fail('no rates for the year(s) of this trip');

  const dayMs = 86400000;
  const firstDay = Math.floor(from / dayMs);
  const lastDay = Math.floor(to / dayMs);
  const days = [];
  for (let d = firstDay; d <= lastDay; d++) {
    const date = new Date(d * dayMs).toISOString().slice(0, 10);
    let allowance;
    if (firstDay === lastDay) {
      allowance = (to - from) > 8 * 3600000 ? rate.partialDay : 0;
    } else {
      allowance = d === firstDay || d === lastDay ? rate.partialDay : rate.fullDay;
    }
    let reduction = 0;
    for (const meal of provided.filter((x) => x.date === date)) {
      for (const kind of ['breakfast', 'lunch', 'dinner']) {
        if (meal[kind]) reduction += rate.fullDay * rate.mealReduction[kind];
      }
    }
    reduction = Math.min(reduction, allowance);
    days.push({ date, allowance: cents(allowance), reduction: cents(reduction), amount: cents(allowance - reduction) });
  }
  const outside = provided.filter((x) => !days.some((day) => day.date === x.date));
  if (outside.length) fail('a meal is dated outside the trip: ' + outside[0].date);

  let mileage = 0;
  if (input.km) {
    const perKm = rate.kilometre[input.vehicle];
    if (!perKm) fail('vehicle must be car or motorcycle when km is given');
    mileage = cents(input.km * perKm);
  }

  const listed = list('receipts').map((r) => {
    if (typeof r.amount !== 'number' || !(r.amount >= 0)) fail('receipt without a valid amount: ' + r.what);
    return r;
  });

  const nights = input.overnights || 0;
  if (nights > lastDay - firstDay) fail('more overnight allowances than nights');

  const totals = {
    dailyAllowance: cents(days.reduce((sum, d) => sum + d.amount, 0)),
    mileage,
    overnight: cents(nights * rate.overnight),
    receipts: cents(listed.reduce((sum, r) => sum + r.amount, 0)),
  };
  totals.total = cents(totals.dailyAllowance + totals.mileage + totals.overnight + totals.receipts);
  totals.advance = cents(input.advance || 0);
  totals.payOut = cents(totals.total - totals.advance);

  return {
    currency: rates.currency, year, rates: rate, days, receipts: listed, totals,
    nextSteps: 'Write the report from documents/templates/travel-expense.md with these figures, '
      + 'then add its card with kanban_card_create on documents/claims, column draft. '
      + 'The report is not finished without the card.',
  };
})();
